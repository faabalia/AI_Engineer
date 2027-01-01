"""Enmascarado de datos personales, sin modelos: reglas sencillas y predecibles."""

import re

CLIENT = "[cliente]"
PHONE = "[teléfono]"

# De 9 a 14 dígitos, con espacios, puntos, guiones o paréntesis entre ellos y un "+" opcional.
# Los límites (?<!...) y (?!...) evitan cortar un trozo de un número o de un código más largo.
PHONE_PATTERN = re.compile(r"(?<![\w+])\+?\(?\d(?:[ .\-()]*\d){8,13}(?!\w)")

# Partículas de los apellidos: solas no identifican a nadie.
PARTICLES = {"de", "del", "la", "las", "los", "san", "y"}


def mask_phones(text: str) -> str:
    return PHONE_PATTERN.sub(PHONE, text)


def mask_names(text: str, names: list[str]) -> str:
    """Sustituye cada nombre completo y también cada una de sus palabras."""
    variants: set[str] = set()
    for name in names:
        words = name.split()
        if not words:
            continue
        variants.add(" ".join(words))
        variants.update(w for w in words if len(w) >= 3 and w.lower() not in PARTICLES)
    if not variants:
        return text
    # Los más largos primero: "Nerea Quintanilla" da un solo [cliente], no dos.
    alternatives = "|".join(re.escape(v) for v in sorted(variants, key=len, reverse=True))
    return re.sub(rf"\b(?:{alternatives})\b", CLIENT, text, flags=re.IGNORECASE)


def mask_personal_data(text: str, names: list[str]) -> str:
    return mask_names(mask_phones(text), names)
