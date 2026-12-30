Feature: Account transfers

  Scenario Outline: Allocate and return funds for <account>
    Given account "<account>" has <history> previous transfers
    And the opening balances are:
      | Current | <opening> |
      | Bills   | 0         |
      | Travel  | 0         |
      | Savings | 0         |
      | Gifts   | 0         |
      | Meals   | 0         |
      | Fees    | 0         |
    When I transfer <amount> from "Current" to "Bills"
    And I transfer <amount> from "Current" to "Travel"
    And I transfer <amount> from "Current" to "Savings"
    And I transfer <amount> from "Current" to "Gifts"
    And I transfer <amount> from "Current" to "Meals"
    And I transfer <amount> from "Current" to "Fees"
    Then the "allocated" balances are:
      | Wallet  | Credits     |
      | Current | <remaining> |
      | Bills   | <amount>    |
      | Travel  | <amount>    |
      | Savings | <amount>    |
      | Gifts   | <amount>    |
      | Meals   | <amount>    |
      | Fees    | <amount>    |
    When I transfer <amount> from "Bills" to "Current"
    And I transfer <amount> from "Travel" to "Current"
    And I transfer <amount> from "Savings" to "Current"
    And I transfer <amount> from "Gifts" to "Current"
    And I transfer <amount> from "Meals" to "Current"
    And I transfer <amount> from "Fees" to "Current"
    Then the "returned" balances are:
      | Wallet  | Credits   |
      | Current | <opening> |
      | Bills   | 0         |
      | Travel  | 0         |
      | Savings | 0         |
      | Gifts   | 0         |
      | Meals   | 0         |
      | Fees    | 0         |
    And the statement summary is:
      """
      Account <account>
      Transfers: <total>
      Available: <opening> credits
      """

    Examples:
      | account | history | opening | amount | remaining | total |
      | small-1 | 8       | 100     | 10     | 40        | 20    |
      | small-2 | 24      | 180     | 20     | 60        | 36    |
      | small-3 | 40      | 250     | 30     | 70        | 52    |
      | large-4 | 1000    | 900     | 75     | 450       | 1012  |
