@ui
Feature: Find equipment requests and manage workspace access
  Reviewers can identify assigned equipment requests without gaining new decision permissions.

  @id-job-008 @draft @needs-human-validation @category-supporting
  Scenario: Distinguish similar assigned equipment requests
    Given I am signed in as an equipment reviewer in "Harbor Works"
    And "Field Operations" and "Support" have each requested two laptops for my review
    And the field laptops are for "Site surveys" at "North depot"
    When I open the equipment approval queue on my dashboard
    Then I can identify the two laptop requests by team before opening either one
    When I open the laptop request for the "Field Operations" team
    Then I see two laptops for "Field Operations" at "North depot" for "Site surveys"
    And the equipment decision is still pending

  @id-job-009 @draft @needs-human-validation @category-supporting
  Scenario: Recover when an assigned request detail is unavailable
    Given I am signed in as an equipment reviewer in "Harbor Works"
    And an equipment request assigned to me is listed in my approval queue
    And that request becomes unavailable before I open its details
    When I open the assigned request
    Then I am told that the equipment request is unavailable
    And I see no restricted request details
    When I return to the equipment queue from the message
    Then the unavailable request is absent from the queue

  # Temporarily skipped at the requester's direction. The approved future lookup uses workforce profile display name plus organization unit; the data model and lookup are not implemented yet. Keep the original acceptance steps and remove @skip only after implementation and browser verification.
  @id-job-010 @skip @draft @needs-human-validation @category-supporting
  Scenario: Find the correct account before granting a workspace role
    Given I am the initial administrator of "Harbor Works"
    And two linked workforce accounts named "Alex Lee" belong to different teams
    And I know the intended reviewer works in "Field Operations" but do not know their account ID
    When I look up "Alex Lee" in workspace role settings
    Then I can distinguish the linked accounts by team without seeing accounts from another workspace
    When I grant the equipment reviewer role to "Alex Lee" in "Field Operations"
    Then I see the active grant for that account alone after reopening workspace roles

  @id-job-011 @draft @needs-human-validation @category-supporting
  Scenario: Revoke the intended workspace role grant
    Given I am the initial administrator of "Harbor Works"
    And the member "reviewer@example.test" has the equipment reviewer role in "Harbor Works"
    And another linked member holds the same equipment reviewer role
    And "reviewer@example.test" also holds the employee role
    When I revoke the equipment reviewer role from "reviewer@example.test"
    Then I receive confirmation that the equipment reviewer role was revoked
    And that member no longer has the equipment reviewer role in "Harbor Works"
    And the other member retains the equipment reviewer role
    And the employee role for "reviewer@example.test" remains active
