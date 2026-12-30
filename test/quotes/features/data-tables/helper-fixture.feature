Feature: Table helper fixture

  Background:
    Given a step 1
      | id | quotes | symbols       | escaped   |
      | 1  | '"`    | $$ $& ${name} | α\|β\n☃\🎲 |
    And another step

  Scenario: Scenario 1
    Given a step 2
      | id | quotes | symbols  | escaped   |
      | 2  | '"`    | $1 $' $` | α\|β\n☃\🎲 |
    And another step
