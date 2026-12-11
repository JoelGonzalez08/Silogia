"""
LLM Service - Async OpenAI integration using single-call Structured Outputs.
"""
import os
from typing import List, Optional, Tuple

from openai import AsyncOpenAI
from pydantic import BaseModel, Field

from app.schemas.schemas import ArgumentComponent, ArgumentSuggestion


class ComponentSuggestionOutput(BaseModel):
    """Structured suggestion for a single argumentative component."""

    component_index: int = Field(
        description="Índice 0-based del componente en la lista numerada proporcionada."
    )
    diagnosis: str = Field(
        description="Etiqueta breve de la mejora (3-6 palabras), p.ej. 'Respaldar con evidencia empírica'."
    )
    explanation: str = Field(
        description="Sugerencia específica y práctica para mejorar este componente (máximo 2 oraciones)."
    )
    suggested_rewrite: str = Field(
        description="Propuesta concreta de reescritura académica manteniendo la idea del autor."
    )


class ArgumentFeedbackOutput(BaseModel):
    """Complete structured feedback for the whole text in a single LLM call."""

    overall_coherence: str = Field(
        description="Evaluación breve (2-3 oraciones) de la coherencia lógica global entre premisas, conclusiones y sección."
    )
    suggestions: List[ComponentSuggestionOutput] = Field(
        default_factory=list,
        description="Lista con una sugerencia por cada componente relevante.",
    )


class LLMService:
    """Service for generating argumentative feedback using AsyncOpenAI."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        timeout: Optional[float] = None,
    ):
        self.model = model or os.getenv("OPENAI_MODEL", "gpt-4o-mini")
        self.timeout = timeout or float(os.getenv("OPENAI_TIMEOUT", "25.0"))
        self.client = (
            AsyncOpenAI(api_key=api_key, timeout=self.timeout) if api_key else None
        )

    async def generate_feedback_for_analysis(
        self,
        premises: List[ArgumentComponent],
        conclusions: List[ArgumentComponent],
        full_text: str = "",
        section_type: Optional[str] = None,
    ) -> Tuple[List[ArgumentSuggestion], Optional[str]]:
        """
        Generate component-level suggestions (with concrete rewrites) and global coherence
        in a single non-blocking AsyncOpenAI Structured Output call.
        """
        if os.getenv("E2E_TEST_MODE", "false").strip().lower() in ("1", "true", "yes"):
            components_e2e: List[ArgumentComponent] = list(premises) + list(conclusions)
            if not components_e2e:
                return [], None
            section_label = section_type.strip() if section_type else "General"
            stub_suggestions = [
                ArgumentSuggestion(
                    component_type=comp.type,
                    original_text=comp.text,
                    suggestion="Fortalecer precisión y respaldo" if comp.type == "premise" else "Explicitar alcance de conclusión",
                    explanation=f"En la sección {section_label}, este componente puede precisar mejor la evidencia empírica.",
                    suggested_rewrite=f"{comp.text.rstrip('.')} con respaldo empírico verificable.",
                    applied=False,
                    llm_model="e2e-stub",
                )
                for comp in components_e2e
            ]
            return (
                stub_suggestions,
                f"Coherencia sólida evaluada en modo E2E para la sección {section_label}.",
            )

        if not self.client or (not premises and not conclusions):
            return [], None

        components: List[ArgumentComponent] = list(premises) + list(conclusions)
        numbered_lines = []
        for idx, comp in enumerate(components):
            label = "PREMISA" if comp.type == "premise" else "CONCLUSIÓN"
            numbered_lines.append(f"[{idx}] {label}: \"{comp.text}\"")

        section_label = section_type.strip() if section_type else "General"
        context_excerpt = (full_text or "").strip()[:6000]

        user_prompt = (
            f"Sección académica del documento: {section_label}\n\n"
            f"Texto completo (contexto):\n\"\"\"\n{context_excerpt}\n\"\"\"\n\n"
            f"Componentes argumentativos detectados ({len(components)}):\n"
            + "\n".join(numbered_lines)
            + "\n\nGenera exactamente una entrada en `suggestions` por cada índice del 0 al "
            f"{len(components) - 1}, evaluando cómo cada componente apoya o concluye el argumento "
            "dentro de esta sección."
        )

        try:
            resp = await self.client.chat.completions.parse(
                model=self.model,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "Eres un experto en argumentación académica en español. "
                            "Evalúas rigor lógico, evidencia, marcadores discursivos y adecuación "
                            "a la sección del texto. Sé preciso, constructivo y conciso."
                        ),
                    },
                    {"role": "user", "content": user_prompt},
                ],
                response_format=ArgumentFeedbackOutput,
                temperature=0.4,
                max_tokens=1800,
            )
            parsed: Optional[ArgumentFeedbackOutput] = resp.choices[0].message.parsed
            if not parsed:
                return [], None

            suggestions: List[ArgumentSuggestion] = []
            seen_indices = set()
            for item in parsed.suggestions:
                if item.component_index in seen_indices:
                    continue
                if not (0 <= item.component_index < len(components)):
                    continue
                seen_indices.add(item.component_index)
                comp = components[item.component_index]
                default_title = (
                    "Fortalece esta premisa"
                    if comp.type == "premise"
                    else "Mejora esta conclusión"
                )
                suggestions.append(
                    ArgumentSuggestion(
                        component_type=comp.type,
                        original_text=comp.text,
                        suggestion=item.diagnosis.strip() or default_title,
                        explanation=item.explanation.strip(),
                        suggested_rewrite=item.suggested_rewrite.strip() or None,
                        applied=False,
                        llm_model=self.model,
                    )
                )

            coherence = parsed.overall_coherence.strip() if parsed.overall_coherence else None
            return suggestions, coherence
        except Exception as e:
            print(f"Error generating structured LLM feedback: {e}")
            return [], None

    async def generate_suggestions_for_components(
        self,
        premises: List[ArgumentComponent],
        conclusions: List[ArgumentComponent],
        full_text: str = "",
        section_type: Optional[str] = None,
    ) -> List[ArgumentSuggestion]:
        """Backwards-compatible helper returning only the list of suggestions."""
        suggestions, _ = await self.generate_feedback_for_analysis(
            premises=premises,
            conclusions=conclusions,
            full_text=full_text,
            section_type=section_type,
        )
        return suggestions

    async def generate_general_recommendations(
        self,
        premises: List[str],
        conclusions: List[str],
    ) -> str:
        """Generate general recommendations for improving the argument (legacy endpoint)."""
        if os.getenv("E2E_TEST_MODE", "false").strip().lower() in ("1", "true", "yes"):
            components_e2e: List[ArgumentComponent] = list(premises) + list(conclusions)
            if not components_e2e:
                return [], None
            section_label = section_type.strip() if section_type else "General"
            stub_suggestions = [
                ArgumentSuggestion(
                    component_type=comp.type,
                    original_text=comp.text,
                    suggestion="Fortalecer precisión y respaldo" if comp.type == "premise" else "Explicitar alcance de conclusión",
                    explanation=f"En la sección {section_label}, este componente puede precisar mejor la evidencia empírica.",
                    suggested_rewrite=f"{comp.text.rstrip('.')} con respaldo empírico verificable.",
                    applied=False,
                    llm_model="e2e-stub",
                )
                for comp in components_e2e
            ]
            return (
                stub_suggestions,
                f"Coherencia sólida evaluada en modo E2E para la sección {section_label}.",
            )

        if not self.client or (not premises and not conclusions):
            return self._fallback_recommendations()

        prompt = (
            "Eres un asistente experto en argumentación académica.\n\n"
            "A continuación verás una lista de premisas y conclusiones extraídas de un texto.\n"
            "Para cada elemento, genera **exactamente una** sugerencia clara y práctica que ayude a mejorar esa premisa o conclusión.\n"
            "Las sugerencias deben ser específicas y directamente aplicables.\n"
            "Además, haz un solo párrafo por sugerencia (uno para cada premisa y conclusión) sin agregar títulos ni numeraciones.\n\n"
        )

        if premises:
            prompt += "Premisas:\n" + "\n".join(f"- {p}" for p in premises) + "\n\n"

        if conclusions:
            prompt += "Conclusiones:\n" + "\n".join(f"- {c}" for c in conclusions) + "\n\n"

        prompt += "Ahora, genera las sugerencias solicitadas."

        try:
            resp = await self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {
                        "role": "system",
                        "content": "Eres un experto en argumentación académica. Responde de forma clara y concisa.",
                    },
                    {"role": "user", "content": prompt},
                ],
                max_tokens=500,
                temperature=0.5,
            )
            return (resp.choices[0].message.content or "").strip() or self._fallback_recommendations()
        except Exception as e:
            print(f"Error generating recommendations: {e}")
            return self._fallback_recommendations()

    def _fallback_recommendations(self) -> str:
        """Fallback recommendations when OpenAI is not available"""
        return (
            "Recomendaciones para mejorar tu argumento:\n\n"
            "1. Fortalece las premisas con más evidencia\n"
            "2. Clarifica la conexión lógica\n"
            "3. Considera contrargumentos"
        )
