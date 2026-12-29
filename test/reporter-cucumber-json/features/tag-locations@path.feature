@feature
Feature: Tag locations

  @rule
  Rule: Rule 1

    @shared
    Scenario Outline: Scenario <n>
      Given success step <n>

      @shared
      @first
      Examples:
        | n |
        | 1 |

      @shared
      @second
      Examples:
        | n |
        | 2 |
