Feature: Large scenario metadata

  Scenario Outline: Scenario <n>
    Given a step with <value>
    And a step that passes
    And a step that passes
    And a step that passes
    And a step that passes
    And a step that passes
    And a step that passes
    And a step that passes
    And a step that passes
    Then a step that passes the second time

    Examples:
      | n  | value                            |
      | 1  | one                              |
      | 2  | two                              |
      | 3  | three                            |
      | 4  | four                             |
      | 5  | five                             |
      | 6  | six                              |
      | 7  | seven                            |
      | 8  | eight                            |
      | 9  | nine                             |
      | 10 | " ' ` ${literal} \path\nnext line |
