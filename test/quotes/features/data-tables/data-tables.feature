Feature: Large data tables

  Scenario Outline: Scenario <id>
    Given a step <id>
      | id   | quotes | symbols   | escaped   |
      | <id> | '"`    | <symbols> | α\|β\n☃\🎲 |
    And a step <id>
      | id   | quotes | symbols   | escaped   |
      | <id> | '"`    | <symbols> | α\|β\n☃\🎲 |

    Examples:
      | id | symbols       |
      | 1  | $$ $& ${name} |
      | 2  | $1 $' $`      |
