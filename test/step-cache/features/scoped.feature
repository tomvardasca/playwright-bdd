Feature: Repeated steps in different scopes

  @special
  Scenario: Scenario 1
    Given a step
      | first |
    And a step
      | second |

  @other
  Scenario: Scenario 2
    Given a step
      | third |

  @other
  @disabled
  Scenario: Scenario 3
    Given a step
      | fourth |
