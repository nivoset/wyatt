@ui
Feature: Complete and review time-off requests
  Draft scenarios check that employees and managers can identify requests, act on them, and recover when assignments change.

  @id-job-001 @draft @needs-human-validation @category-supporting
  Scenario: Distinguish two same-date requests assigned to a manager
    Given I am reviewing my assigned time-off requests as a line manager in "Harbor Works"
    And "Avery Chen" and "Sam Rivera" both requested paid time off for April 12 and 13, 2027
    And both requests are assigned to me while a third is assigned to another manager
    When I open the assigned time-off queue on my dashboard
    Then I see separate pending requests labeled "Avery Chen" and "Sam Rivera" for those dates
    And I do not see requests assigned to a different manager
    When I open the request for "Avery Chen"
    Then the pending request identifies "Avery Chen", paid time off and April 12 and 13, 2027
    When I approve Avery's request
    Then I see confirmation that Avery's request was approved
    And only the request for "Sam Rivera" remains in my pending queue

  @id-job-002 @draft @needs-human-validation @category-supporting
  Scenario: Employee sees the result of an approved time-off request
    Given I am signed in as an employee with paid time-off access
    And another employee has a pending request for April 12 and 13, 2027
    And my manager reviews my paid time-off requests
    When I submit a request under "paid-time-off" for April 12 and 13, 2027
    Then I see my request for those dates awaiting review
    When my manager approves my request
    And I return to my employee dashboard
    Then I see my April 12 and 13, 2027 request marked approved
    And the approved request still shows the "paid-time-off" policy
    And I do not see another employee's request

  @id-job-003 @draft @needs-human-validation @category-supporting
  Scenario: Recover when a pending request is no longer assigned to me
    Given I am reviewing my assigned time-off requests as a line manager in "Harbor Works"
    And I am the assigned approver for a pending paid time-off request
    When I open that request from my dashboard
    And the request is reassigned before I approve it
    And I try to approve the request
    Then I see that Wyatt could not approve the request because it is no longer assigned to me
    And I do not see confirmation that the request was approved
    And the request no longer appears in my assigned pending queue
    And the new approver still sees the request awaiting a decision
