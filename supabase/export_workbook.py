"""Export a private wedding workbook snapshot to stdout. Requires openpyxl.
Use only local private storage for output. Formula results come from Excel's cache.
"""
import datetime as dt
import json
import re
import sys

import openpyxl


def display(value, fmt):
    if value is None:
        return ""
    if isinstance(value, dt.datetime):
        return value.strftime("%d/%m/%Y %H:%M" if value.time() else "%d/%m/%Y")
    if isinstance(value, dt.time):
        return value.strftime("%H:%M:%S" if value.second else "%H:%M")
    if isinstance(value, bool):
        return "✓" if value else "☐"
    if isinstance(value, (float, int)):
        if "%" in fmt:
            return f"{value * 100:.10g}%".replace(".", ",")
        if "#,##" in fmt or "đ" in fmt:
            places = 3 if ".000" in fmt else 0
            if value != round(value, places):
                places = len(str(value).partition(".")[2])
            number = f"{value:,.{places}f}".translate(str.maketrans(",.", ".,"))
            return number + (" đ" if "đ" in fmt else "")
        if re.fullmatch("0+", fmt) and int(value) == value:
            return str(int(value)).zfill(len(fmt))
        if int(value) == value:
            return str(int(value))
    return str(value)


def export(path):
    source = openpyxl.load_workbook(path)
    cached = openpyxl.load_workbook(path, data_only=True)
    sheets = []
    for sheet in source:
        rows = []
        numbers = []
        for number, row in enumerate(sheet.rows, 1):
            cells = []
            for cell in row:
                value = cached[sheet.title][cell.coordinate].value
                item = {"v": display(value, cell.number_format)}
                if cell.comment:
                    item["n"] = cell.comment.text
                link = cell.hyperlink.target if cell.hyperlink else None
                if cell.data_type == "f":
                    match = re.match(r'=HYPERLINK\("(https?://[^"]+)"', cell.value, re.I)
                    if match:
                        link = match[1]
                if link and link.startswith(("https://", "http://")):
                    item["h"] = link
                cells.append(item)
            while cells and cells[-1] == {"v": ""}:
                cells.pop()
            if not cells:
                continue
            first = cells[0]["v"].strip().upper()
            for item in cells:
                if first in ("STT", "NHÓM", "LỄ CƯỚI", "NO.", "HẠNG MỤC"):
                    item["header"] = True
                if first.startswith(("TỔNG", "TOTAL")):
                    item["total"] = True
            rows.append(cells)
            numbers.append(number)
        sheets.append({"title": sheet.title, "rows": rows, "rowNumbers": numbers})
    return sheets


if __name__ == "__main__":
    print(json.dumps(export(sys.argv[1]), separators=(",", ":")))
