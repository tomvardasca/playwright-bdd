Feature: Rule Backgrounds

  Background: Setup
    Given I log "feature"

  Scenario: Scenario 1
    Given I log "scenario 1"

  Rule: Repeated title

    Background: Setup
      Given I log "first rule"

    Scenario Outline: Scenario <n>
      Given I log "scenario <n>"

      Examples:
        | n |
        | 2 |
        | 3 |

  @excluded
  Rule: Repeated title

    Background: Setup
      Given I log "excluded rule"

    Scenario: Scenario 4
      Given I log "scenario 4"

  Rule: Repeated title

    Background: Setup
      Given I log "last rule"

    Scenario: Scenario 5
      Given I log "scenario 5"

  Rule: Repeated title

    Scenario: Scenario 6
      Given I log "scenario 6"
