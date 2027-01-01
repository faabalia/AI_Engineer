from etl.connectors.pdf_markdown import merge_split_tables, promote_title

TABLE = "| A   | B |\n|-----|---|\n| 1   | 2 |"


def test_moves_the_title_to_the_top():
    markdown = "## 1. Uno\n\ntexto\n\n## Título"
    assert promote_title(markdown, "Título") == "# Título\n\n## 1. Uno\n\ntexto"


def test_merges_a_table_split_in_two():
    second = "| A | B   |\n|---|-----|\n| 3 | 4   |"
    assert merge_split_tables(f"{TABLE}\n\n{second}") == f"{TABLE}\n| 3 | 4   |"


def test_keeps_tables_with_different_headers():
    other = "| C | D |\n|---|---|\n| 3 | 4 |"
    assert merge_split_tables(f"{TABLE}\n\n{other}") == f"{TABLE}\n\n{other}"


def test_keeps_equal_tables_separated_by_text():
    markdown = f"{TABLE}\n\ntexto\n\n{TABLE}"
    assert merge_split_tables(markdown) == markdown
