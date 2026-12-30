Feature: Scoped steps with overlapping prefixes

  @special
  Scenario: Scenario 1
    Given a step
    And a scoped step
    When a scoped step

  @ordinary
  Scenario: Scenario 2
    Given a scoped step
