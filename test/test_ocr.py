import argparse
import asyncio
from pathlib import Path

from rag.extractor import extract_text


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the extractor on one local document.")
    parser.add_argument("path", type=Path)
    path = parser.parse_args().path
    result = asyncio.run(extract_text(path.read_bytes(), file_name=path.name))
    print(f"extractor={result.extractor} scanned={result.is_scanned} score={result.ocr_score:.6f}\n")
    print(result.text[:3000])


if __name__ == "__main__":
    main()
