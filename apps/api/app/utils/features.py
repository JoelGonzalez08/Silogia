"""
Feature extraction utilities for the Spanish CRF argument-mining model.
Optimized with lazy thread-safe model initialization, bounded LRU caches,
and single-pass per-sentence precomputation of sentiment and lemmas.
"""
from functools import lru_cache
import threading
from typing import Optional, Sequence

_model_lock = threading.Lock()
_sentiment_model = None
_spacy_nlp = None


def _get_sentiment():
    global _sentiment_model
    if _sentiment_model is None:
        with _model_lock:
            if _sentiment_model is None:
                from sentiment_analysis_spanish import sentiment_analysis

                _sentiment_model = sentiment_analysis.SentimentAnalysisSpanish()
    return _sentiment_model


def _get_spacy_nlp():
    global _spacy_nlp
    if _spacy_nlp is None:
        with _model_lock:
            if _spacy_nlp is None:
                import spacy

                _spacy_nlp = spacy.load("es_core_news_sm")
    return _spacy_nlp


def preload_feature_models() -> None:
    """Eagerly load sentiment and spaCy models (used during FastAPI lifespan startup)."""
    _get_sentiment()
    _get_spacy_nlp()


@lru_cache(maxsize=20000)
def _cached_sentiment(token_lower: str):
    try:
        return _get_sentiment().sentiment(token_lower)
    except Exception:
        return "neutral"


@lru_cache(maxsize=20000)
def _cached_lemma(token: str) -> str:
    try:
        doc = _get_spacy_nlp()(token)
        return doc[0].lemma_ if doc else token
    except Exception:
        return token


def _token_basic_features(token: str, postag: str, prefix: str = "") -> dict:
    p2 = postag[:2] if len(postag) >= 2 else postag
    return {
        f"{prefix}token.lower()": token.lower(),
        f"{prefix}word[-3:]": token[-3:],
        f"{prefix}word[-2:]": token[-2:],
        f"{prefix}word.isupper()": token.isupper(),
        f"{prefix}word.islower()": token.islower(),
        f"{prefix}word.istitle()": token.istitle(),
        f"{prefix}word.isdigit()": token.isdigit(),
        f"{prefix}word.length": len(token),
        f"{prefix}postag": postag,
        f"{prefix}postag[:2]": p2,
    }


def caracteristicas(
    oracion,
    i: int,
    ventana: int,
    incluir_sentimiento: bool,
    lemmatizar: bool,
    _precomputed_sentiments: Optional[Sequence] = None,
    _precomputed_lemmas: Optional[Sequence[str]] = None,
) -> dict:
    token = oracion[i][0]
    postag = oracion[i][1]
    p2 = postag[:2] if len(postag) >= 2 else postag

    feats = {
        "bias": 1.0,
        "token.lower()": token.lower(),
        "token.upper()": token.upper(),
        "word[-3:]": token[-3:],
        "word[-2:]": token[-2:],
        "word[-1:]": token[-1:],
        "word[:2]": token[:2],
        "word[:3]": token[:3],
        "word.isupper()": token.isupper(),
        "word.islower()": token.islower(),
        "word.istitle()": token.istitle(),
        "word.isdigit()": token.isdigit(),
        "word.isalpha()": token.isalpha(),
        "word.isalnum()": token.isalnum(),
        "word.length": len(token),
        "word.has_hyphen": "-" in token,
        "word.has_apostrophe": "'" in token,
        "postag": postag,
        "postag[:2]": p2,
    }

    if incluir_sentimiento:
        feats["sentiment"] = (
            _precomputed_sentiments[i]
            if _precomputed_sentiments is not None
            else _cached_sentiment(token.lower())
        )

    if lemmatizar:
        feats["lemma"] = (
            _precomputed_lemmas[i]
            if _precomputed_lemmas is not None
            else _cached_lemma(token)
        )
    else:
        feats["lemma"] = token

    n_tokens = len(oracion)

    # Contexto hacia atrás
    for v in range(1, ventana + 1):
        idx_prev = i - v
        if idx_prev >= 0:
            token_prev, postag_prev = oracion[idx_prev][0], oracion[idx_prev][1]
            feats.update(_token_basic_features(token_prev, postag_prev, prefix=f"-{v}:"))
            if incluir_sentimiento:
                feats[f"-{v}:sentiment"] = (
                    _precomputed_sentiments[idx_prev]
                    if _precomputed_sentiments is not None
                    else _cached_sentiment(token_prev.lower())
                )
            if lemmatizar:
                feats[f"-{v}:lemma"] = (
                    _precomputed_lemmas[idx_prev]
                    if _precomputed_lemmas is not None
                    else _cached_lemma(token_prev)
                )
        else:
            feats[f"BOS-{v}"] = True

    # Contexto hacia adelante
    for v in range(1, ventana + 1):
        idx_next = i + v
        if idx_next < n_tokens:
            token_next, postag_next = oracion[idx_next][0], oracion[idx_next][1]
            feats.update(_token_basic_features(token_next, postag_next, prefix=f"+{v}:"))
            if incluir_sentimiento:
                feats[f"+{v}:sentiment"] = (
                    _precomputed_sentiments[idx_next]
                    if _precomputed_sentiments is not None
                    else _cached_sentiment(token_next.lower())
                )
            if lemmatizar:
                feats[f"+{v}:lemma"] = (
                    _precomputed_lemmas[idx_next]
                    if _precomputed_lemmas is not None
                    else _cached_lemma(token_next)
                )
        else:
            feats[f"EOS-{v}"] = True

    # Bigramas y trigramas
    if ventana >= 1:
        if i > 0:
            feats["bigrama_prev"] = f"{oracion[i - 1][0].lower()}_{token.lower()}"
        if i < n_tokens - 1:
            feats["bigrama_next"] = f"{token.lower()}_{oracion[i + 1][0].lower()}"

    if ventana >= 2 and 0 < i < n_tokens - 1:
        feats["trigrama_center"] = (
            f"{oracion[i - 1][0].lower()}_{token.lower()}_{oracion[i + 1][0].lower()}"
        )

    return feats


def sent2features(sent, ventana, incluir_sentimiento, lemma):
    """Extract CRF feature dicts for a tokenized sentence in a single pass."""
    sentiments = (
        [_cached_sentiment(tok[0].lower()) for tok in sent]
        if incluir_sentimiento
        else None
    )
    lemmas = (
        [_cached_lemma(tok[0]) for tok in sent]
        if lemma
        else None
    )
    return [
        caracteristicas(
            sent,
            i,
            ventana,
            incluir_sentimiento,
            lemma,
            _precomputed_sentiments=sentiments,
            _precomputed_lemmas=lemmas,
        )
        for i in range(len(sent))
    ]


def sent2labels(sent):
    return [label for token, pos_tag, label in sent]


def sent2tokens(sent):
    return [token for token, pos_tag, label in sent]
