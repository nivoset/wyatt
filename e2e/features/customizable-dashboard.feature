@ui
Feature: Personalize my workspace dashboard
  Each workspace has a shared default widget layout. People can customize their own dashboard with widgets they are authorized to view.

  @id-dashboard-001 @draft @needs-human-validation
  Scenario: See the workspace default dashboard
    Given my workspace has a shared default dashboard layout
    When I open my dashboard
    Then I see the widgets in the workspace default layout

  @id-dashboard-002 @draft @needs-human-validation
  Scenario: Discover and add an authorized widget
    Given I can view my own time-off requests
    And I have no permission to view equipment approvals
    And I already have widgets on my dashboard
    When I open the available-widget list
    Then I can find "My time off"
    And I cannot add "Equipment approval queue"
    When I add "My time off"
    Then it appears on my dashboard
    And my existing widgets remain

  @id-dashboard-003 @draft @needs-human-validation
  Scenario: Remove a widget from my dashboard
    Given "My time off" is on my dashboard
    When I remove "My time off" from my dashboard
    Then "My time off" is no longer on my dashboard
    And "My time off" remains available to add

  @id-dashboard-004 @draft @needs-human-validation
  Scenario: Keep my dashboard changes personal
    Given another person in my workspace has a customized dashboard
    When I add "My time off" to my dashboard
    Then the other person's dashboard is unchanged
    And the workspace default dashboard is unchanged

  @id-dashboard-005 @draft @needs-human-validation
  Scenario: Keep business records unchanged when personalizing my dashboard
    Given I have a time-off request awaiting review
    When I add or remove a widget on my dashboard
    Then the time-off request remains unchanged

  @id-dashboard-006 @draft @needs-human-validation
  Scenario: Keep my personal layout when workspace defaults change
    Given I have a personal dashboard layout that differs from the workspace default
    When a workspace administrator changes the default dashboard layout
    Then my personal dashboard layout remains unchanged

  @id-dashboard-007 @draft @needs-human-validation
  Scenario: Prevent adding a widget after its permission is removed
    Given "Equipment approval queue" is on my dashboard
    And my permission to view equipment approvals is removed
    When I open my dashboard
    Then "Equipment approval queue" is not available to me
    And I cannot view equipment approval details
