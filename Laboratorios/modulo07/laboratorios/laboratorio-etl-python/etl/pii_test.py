import pytest

from etl.pii import mask_names, mask_personal_data, mask_phones


@pytest.mark.parametrize(
    "phone",
    ["612 345 678", "+34 699-112-233", "911.22.33.44", "654987321", "(655) 44 33 22", "600 00 11 22"],
)
def test_masks_phone_formats(phone):
    assert mask_phones(f"Llama al {phone}.") == "Llama al [teléfono]."


@pytest.mark.parametrize(
    "text",
    ["pedido 20261215", "cuesta 31 €", "de 25.001 a 40.000 €", "ref CUB-28", "TK-2001", "código A612345678"],
)
def test_keeps_numbers_that_are_not_phones(text):
    assert mask_phones(text) == text


def test_full_name_becomes_a_single_mark():
    assert mask_names("Soy Nerea Quintanilla.", ["Nerea Quintanilla"]) == "Soy [cliente]."


def test_masks_each_word_of_the_name_ignoring_case():
    assert mask_names("IVÁN y el señor berrocal", ["Iván Berrocal"]) == "[cliente] y el señor [cliente]"


def test_keeps_particles_and_words_that_only_contain_the_name():
    text = "El sillín del Olmo y el olmedo"
    assert mask_names(text, ["Lucía del Olmo"]) == "El sillín del [cliente] y el olmedo"


def test_without_names_nothing_changes():
    assert mask_names("hola", []) == "hola"
    assert mask_names("hola", [""]) == "hola"


def test_masks_both_kinds_of_data():
    assert mask_personal_data("Rosa, 600 00 11 22", ["Rosa Iturbe"]) == "[cliente], [teléfono]"
