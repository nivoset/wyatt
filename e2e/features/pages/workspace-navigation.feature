@ui
Feature: Reach my work and return to it without changing workspace
  The workspace overview is reserved for the initial administrator.
  A signed-in member with dashboard access needs a home destination too.

  @id-nav-001 @draft @needs-human-validation @category-supporting
  Scenario: Resume work after signing in from a workspace dashboard
    Given my verified employee account has dashboard access in "Harbor Works" without administrator access
    And I have no active session or pending invitation
    When I visit the "Harbor Works" dashboard and follow its sign-in link
    And I finish signing in with my employee account
    Then I reach my dashboard in "Harbor Works" without signing in again
    And I see my work profile without workspace administration actions

  @id-nav-002 @draft @needs-human-validation @category-supporting
  Scenario: Return home from a review without losing access to my queue
    Given I am reviewing an assigned equipment request in "Harbor Works" as a non-administrator
    When I follow "Wyatt home" from the request details
    Then I return to my "Harbor Works" dashboard with the equipment queue in view
    And the request is still awaiting my review
    And I have no access to workspace role management

  @id-nav-003 @draft @needs-human-validation @category-supporting
  Scenario: Keep the administrator path between overview, roles and dashboard
    Given I am the initial administrator viewing the "Harbor Works" overview
    When I follow "Manage workspace roles" from the overview
    Then I see active role assignments for "Harbor Works"
    When I follow "Dashboard" from workspace roles
    And I follow "Wyatt home" from my administrator dashboard
    Then I see the "Harbor Works" overview with its jurisdiction and dashboard link

  @id-nav-004 @draft @needs-human-validation @category-supporting
  Scenario: Recover from a workspace link with the wrong account
    Given my current account has no access to "Harbor Works"
    When I follow a saved "Harbor Works" dashboard link
    Then I see that access is unavailable without any workspace records or counts
    And I can switch accounts from the access message
    When I sign in with a verified employee account linked to "Harbor Works"
    Then I reach that employee's "Harbor Works" dashboard

  @id-nav-005 @draft @needs-human-validation @category-supporting
  Scenario: Preserve a contractor invitation through sign-in
    Given I have a valid unused contractor invitation for "Harbor Works"
    When I follow the invitation and sign in with its matching verified email
    Then I reach the invited contractor onboarding in "Harbor Works"
    When I follow "Open my dashboard" from contractor onboarding
    Then I see my engagement in "Harbor Works" without administrator actions
    And I can return to that engagement through "Onboarding"

  @id-nav-006 @draft @needs-human-validation @category-supporting
  Scenario: Distinguish a role preview from work I can act on
    Given I am using the line manager test account on the sample dashboard
    When I follow "Sample work" using the keyboard
    Then I can tell that the listed requests are examples
    And the preview offers no action that changes a live request
    When I follow the time-off demo link from the preview
    Then I can submit a sample request and switch to the manager view
