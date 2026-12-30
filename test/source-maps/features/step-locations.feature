Feature: Repeated step locations

  Background:
    Given a step

  Rule: Rule 1

    Background:
      Given a step

    Scenario Outline: Scenario <n>
      Given a step
      And a step

      Examples:
        | n |
        | 1 |
        | 2 |
