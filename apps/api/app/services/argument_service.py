"""
Argument Analysis Service - Business logic for CRF-based argument extraction
"""
import asyncio
import hashlib
import os
import threading
from typing import List, Tuple

from app.schemas.schemas import ArgumentComponent
from app.utils import features

EXPECTED_MODEL_HASH = os.getenv(
    "CRF_MODEL_SHA256",
    "514012e4fa6d48e3d42f1c279945ad3a09a525ff14870420ccad96e1ef39b9d0",
)


def verify_file_integrity(filepath: str, expected_hash: str) -> None:
    """Verify SHA-256 digest of a serialized model before unpickling it."""
    if not expected_hash:
        return
    sha256_hash = hashlib.sha256()
    with open(filepath, "rb") as f:
        for byte_block in iter(lambda: f.read(4096), b""):
            sha256_hash.update(byte_block)
    actual_hash = sha256_hash.hexdigest().lower()
    if actual_hash != expected_hash.lower():
        raise ValueError(
            f"Integridad comprometida para {filepath}: hash esperado {expected_hash}, obtenido {actual_hash}"
        )


class ArgumentAnalysisService:
    """Service for analyzing argumentative text using CRF model"""

    def __init__(self):
        self.crf_model = None
        self.nlp_stanza = None
        self._init_lock = threading.Lock()
        self._inference_lock = threading.Lock()

    def initialize_models(self):
        """Initialize CRF model (after SHA-256 check), Stanza NLP pipeline, and feature models."""
        if self.crf_model is not None and self.nlp_stanza is not None:
            return

        with self._init_lock:
            if self.crf_model is not None and self.nlp_stanza is not None:
                return

            import joblib
            import stanza

            possible_paths = [
                "crf_model_fold_3_7.pkl",
                "backend/crf_model_fold_3_7.pkl",
                os.path.join(os.path.dirname(__file__), "..", "..", "crf_model_fold_3_7.pkl"),
            ]

            model_path = None
            for path in possible_paths:
                if os.path.exists(path):
                    model_path = path
                    break

            if not model_path:
                raise FileNotFoundError(f"CRF model not found. Tried paths: {possible_paths}")

            # Always verify integrity before joblib.load (pickle deserialization)
            verify_file_integrity(model_path, EXPECTED_MODEL_HASH)

            try:
                self.crf_model = joblib.load(model_path)
                print(f"CRF model loaded successfully from: {model_path}")

                try:
                    self.nlp_stanza = stanza.Pipeline(
                        "es",
                        processors="tokenize,pos,lemma",
                        download_method=None,
                    )
                except Exception:
                    print("Downloading Stanza Spanish model...")
                    stanza.download("es", processors="tokenize,pos,lemma")
                    self.nlp_stanza = stanza.Pipeline(
                        "es",
                        processors="tokenize,pos,lemma",
                        download_method=None,
                    )

                features.preload_feature_models()
            except Exception as e:
                print(f"Warning: Could not initialize CRF/Stanza models: {e}")

    def extract_components(self, text: str) -> Tuple[List[ArgumentComponent], List[ArgumentComponent]]:
        """
        Extract premises and conclusions from text using CRF model.

        Args:
            text: Text to analyze

        Returns:
            Tuple of (premises, conclusions) as ArgumentComponent lists
        """
        if os.getenv("E2E_TEST_MODE", "false").strip().lower() in ("1", "true", "yes"):
            return self._extract_e2e_stub(text)

        try:
            self.initialize_models()
        except ValueError:
            raise
        except Exception as e:
            print(f"Warning: CRF initialization unavailable: {e}")
            return [], []

        premises: List[ArgumentComponent] = []
        conclusions: List[ArgumentComponent] = []

        if self.crf_model is None or self.nlp_stanza is None:
            return premises, conclusions

        with self._inference_lock:
            doc = self.nlp_stanza(text)

            tokens = []
            token_positions = []
            char_position = 0

            for sentence in doc.sentences:
                if hasattr(sentence, "tokens") and sentence.tokens:
                    for token in sentence.tokens:
                        start_char = getattr(token, "start_char", None)
                        end_char = getattr(token, "end_char", None)
                        if start_char is None or end_char is None:
                            found = text.find(token.text, char_position)
                            start_char = found if found != -1 else char_position
                            end_char = start_char + len(token.text)
                        char_position = end_char

                        for word in token.words:
                            tokens.append((word.text, word.upos, None))
                            token_positions.append((start_char, end_char))
                else:
                    for word in sentence.words:
                        tokens.append((word.text, word.upos, None))
                        found = text.find(word.text, char_position)
                        start_char = found if found != -1 else char_position
                        end_char = start_char + len(word.text)
                        token_positions.append((start_char, end_char))
                        char_position = end_char

            feats = features.sent2features(tokens, ventana=3, incluir_sentimiento=True, lemma=True)
            labels = self.crf_model.predict_single(feats)

        current_premise_tokens = []
        current_conclusion_tokens = []

        def _flush_component(bucket: list, comp_type: str, target: list):
            if not bucket:
                return
            tokens_list = [t[0] for t in bucket]
            target.append(
                ArgumentComponent(
                    type=comp_type,
                    text=" ".join(tokens_list),
                    start_pos=bucket[0][1],
                    end_pos=bucket[-1][2],
                    tokens=tokens_list,
                )
            )
            bucket.clear()

        for idx, ((tok, _pos, _), lab) in enumerate(zip(tokens, labels)):
            token_start, token_end = token_positions[idx]

            if lab in ("B-P", "I-P"):
                if lab == "B-P" and current_premise_tokens:
                    _flush_component(current_premise_tokens, "premise", premises)
                current_premise_tokens.append((tok, token_start, token_end))
            else:
                _flush_component(current_premise_tokens, "premise", premises)

            if lab in ("B-C", "I-C"):
                if lab == "B-C" and current_conclusion_tokens:
                    _flush_component(current_conclusion_tokens, "conclusion", conclusions)
                current_conclusion_tokens.append((tok, token_start, token_end))
            else:
                _flush_component(current_conclusion_tokens, "conclusion", conclusions)

        _flush_component(current_premise_tokens, "premise", premises)
        _flush_component(current_conclusion_tokens, "conclusion", conclusions)

        return premises, conclusions

    def _extract_e2e_stub(self, text: str) -> Tuple[List[ArgumentComponent], List[ArgumentComponent]]:
        """Deterministic extraction used only when E2E_TEST_MODE=true."""
        import re

        premises: List[ArgumentComponent] = []
        conclusions: List[ArgumentComponent] = []
        conclusion_markers = ("por lo tanto", "en conclusión", "en conclusion", "por consiguiente", "se concluye")

        cursor = 0
        for raw_sentence in re.split(r"(?<=[.!?])\s+|\n+", text.strip()):
            sent = raw_sentence.strip()
            if not sent:
                continue
            start_pos = text.find(sent, cursor)
            if start_pos == -1:
                start_pos = cursor
            end_pos = start_pos + len(sent)
            cursor = end_pos

            lower = sent.lower()
            comp_type = "conclusion" if any(m in lower for m in conclusion_markers) else "premise"
            comp = ArgumentComponent(
                type=comp_type,
                text=sent,
                start_pos=start_pos,
                end_pos=end_pos,
                tokens=sent.split(),
            )
            if comp_type == "conclusion":
                conclusions.append(comp)
            else:
                premises.append(comp)

        return premises, conclusions

    async def extract_components_async(
        self, text: str
    ) -> Tuple[List[ArgumentComponent], List[ArgumentComponent]]:
        """Run CPU-bound CRF + Stanza inference in a worker thread without blocking FastAPI."""
        return await asyncio.to_thread(self.extract_components, text)

    def extract_simple_components(self, text: str) -> Tuple[List[str], List[str]]:
        """Extract simple text lists of premises and conclusions (for legacy endpoints)."""
        premises, conclusions = self.extract_components(text)
        return [p.text for p in premises], [c.text for c in conclusions]

    async def extract_simple_components_async(self, text: str) -> Tuple[List[str], List[str]]:
        """Run simple component extraction in a worker thread."""
        return await asyncio.to_thread(self.extract_simple_components, text)


argument_service = ArgumentAnalysisService()
