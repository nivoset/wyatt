@ui
Feature: Find and review assigned onboarding paperwork
  People can identify their in-scope paperwork and recover when access is unavailable.

  @id-job-004 @draft @needs-human-validation @category-supporting
  Scenario: Identify the right starter among similar assigned cases
    Given my assigned HR cases are "Avery Chen" in "Case 41" and "Avery Chen" in "Case 42"
    And both cases require proof of training while "Case 43" belongs to another reviewer
    When I open my assigned paperwork queue
    Then each in-scope item identifies its starter and case reference
    And I can open "Case 42" directly from its queue entry
    And cases outside my granted scope are absent

  @id-job-005 @draft @needs-human-validation @category-supporting
  Scenario: Check submitted and outstanding evidence for a starter
    Given I can review the submitted evidence for "Case 42"
    And "Case 42" has a submitted training certificate and an outstanding safety checklist
    When I open "Case 42" from my assigned paperwork queue
    Then I see the submitted training certificate with its authorized evidence reference
    And I see the safety checklist listed as outstanding
    And I see no evidence from another starter's case

  @id-job-006 @draft @needs-human-validation @category-supporting
  Scenario: Find usable documents for my assigned contractor task
    Given my outstanding contractor tasks cover "Site safety" and "Equipment care"
    And another contractor has a similar task outside my access
    When I view my contractor checklist
    Then I can distinguish "Site safety" from "Equipment care" before opening either task
    When I open the "Site safety" task
    Then I can identify its engagement and assigned document references
    And the instructions identify where to find "Site safety handbook" using its document reference
    And the task remains outstanding when opened
    And the other contractor's task is absent

  @id-job-007 @draft @needs-human-validation @category-supporting
  Scenario: Recover from unavailable paperwork access
    Given I saved a link to "Case 42" while I was its assigned HR reviewer
    And "Case 42" has since been assigned to someone else
    When I reopen the saved paperwork link
    Then I see a clear unavailable message without restricted paperwork details
    And I can return to my assigned paperwork queue
    And "Case 42" is absent from that queue
