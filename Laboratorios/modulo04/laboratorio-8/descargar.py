from datasets import load_dataset
import json

dataset = load_dataset(
    "hacktoberfest-corpus-es/colmbian_spanish_news",
    split="train",
    streaming=True
)

documentos = [
    {
        "id": i,
        "texto": noticia["news_title"],
        "categoria": noticia["category"]
    }
    for i, noticia in enumerate(dataset.take(1000))
]

with open("documentos.json", "w", encoding="utf-8") as f:
    json.dump(documentos, f, ensure_ascii=False, indent=2)

print(f"Documentos descargados: {len(documentos)}")