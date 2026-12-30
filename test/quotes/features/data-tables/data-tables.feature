Feature: Large data tables

  Scenario Outline: Scenario <index>
    Given a step <id>
      | id   | quotes | symbols   | escaped   |
      | <id> | '"`    | <symbols> | α\|β\n☃\🎲 |
    And a step <id>
      | id   | quotes | symbols   | escaped   |
      | <id> | '"`    | <symbols> | α\|β\n☃\🎲 |
    And a step with fixtures

    Examples:
      | index | id | symbols       |
      | 1     | 1  | $$ $& ${name} |
      | 2     | 2  | $1 $' $`      |
      | 3     | 1  | $$ $& ${name} |
