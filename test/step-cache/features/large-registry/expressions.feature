Feature: Matching expressions in a large registry

  Scenario: Scenario 1
    Given a step
    And a/b (step) 1
    And a blue step
    And a red step
    And one step
    And one more step
    And 2 steps
    And second
    And outside
    And a short step
    And a long step
    And a block
      """
      text
      """
    And a block
      | value |
