@include
Feature: Filter examples in a rule

  Background:
    Given state 1

  @rule
  Rule: Rule 1

    Background:
      Given state 2

    @outline
    Scenario Outline: Scenario 1
      Given state <state>

      @smoke
      @exclude
      Examples:
        | state |
        | 3     |
        | 4     |

      # title-format: Row <_index_> with state <state>
      @smoke
      Examples:
        | state |
        | 5     |

      Examples:
        | state |
        | 6     |

      @fast
      Examples:
        | state |
        | 7     |

    @outline
    @smoke
    Scenario Outline: Scenario 2
      Given state <state>

      @exclude
      Examples:
        | state |
        | 8     |

    @smoke
    Scenario: Scenario 3
      Given state 9
