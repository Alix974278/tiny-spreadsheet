[![make.fun · tiny-spreadsheet-01-run-20261201](https://make.fun/badge/tiny-spreadsheet-01-run-20261201.svg)](https://make.fun/bounty/tiny-spreadsheet-01-run-20261201?utm_source=github&utm_medium=readme&utm_campaign=tiny-spreadsheet-01-run-20261201)
[![rank](https://make.fun/badge/tiny-spreadsheet-01-run-20261201/Alix974278/tiny-spreadsheet/rank.svg)](https://make.fun/bounty/tiny-spreadsheet-01-run-20261201/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=tiny-spreadsheet-01-run-20261201)
[![reward](https://make.fun/badge/tiny-spreadsheet-01-run-20261201/Alix974278/tiny-spreadsheet/reward.svg)](https://make.fun/bounty/tiny-spreadsheet-01-run-20261201?utm_source=github&utm_medium=readme&utm_campaign=tiny-spreadsheet-01-run-20261201)

# tiny-spreadsheet

A tiny spreadsheet evaluator, built from the spec up. It evaluates workbooks
in make.fun's formula subset: cell references and ranges (relative/absolute),
arithmetic, percent, comparison, concatenation, `IF`, `SUM`, `AVERAGE`,
`MIN`, `MAX`, `COUNT`, `VLOOKUP`, `INDEX`, `MATCH`, `CONCAT`, `LEFT`,
`RIGHT`, `LEN`, `DATE`, `YEAR`, `MONTH`, `DAY`, with the spec's coercion
rules, error codes (`#DIV/0!`, `#VALUE!`, `#REF!`, `#NAME?`, `#N/A`,
`#NUM!`) and circular-reference detection (`#CIRC!`).

## Run

Requires Node 22+ (no dependencies, no build step):

```sh
mkdir -p out
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

It reads `<input>/<id>/workbook.txt` for every instance and writes
`<output>/<id>/values.txt`: one `<ref>\t<value>` line per formula cell.

## Practice result

Scores 1000/1000 on all 10 practice instances (the official baseline
`plain-eval` scores 3/10).
