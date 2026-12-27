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

  Rule: Signed-in workspace members reach their work without seeing prospect marketing or internal tools

    Background:
      Given I am signed in as an employee with dashboard access but no role management permission in "Harbor Works"

    @id-nav-013 @draft @needs-human-validation @category-supporting
    Scenario: Return to my dashboard from the workspace home page
      When I open the root page in my workspace
      Then I reach my dashboard in "Harbor Works" without signing in again
      And I do not see prospect marketing

    @id-nav-014 @draft @needs-human-validation @category-supporting
    Scenario: Return to my dashboard from the workspace products page
      When I open the products page in my workspace
      Then I reach my dashboard in "Harbor Works" without signing in again
      And I do not see prospect marketing

    @id-nav-015 @draft @needs-human-validation @category-supporting
    Scenario: Keep the internal tracking catalog unavailable to customers
      When I open the tracking page in my workspace
      Then I do not see the internal tracking catalog

  Rule: Only members authorized to manage roles in the current workspace can view or change assignments

    @id-nav-007 @draft @needs-human-validation @category-supporting
    Scenario: Deny a direct visit to workspace roles by a non-administrator
      Given I am signed in as an employee with dashboard access but no role management permission in "Harbor Works"
      And "Harbor Works" has active role assignments
      When I open "/settings/workspace-roles" directly in "Harbor Works"
      Then I see that workspace roles are unavailable to me
      And I see no linked account details, role assignments, grant form or revoke controls

    @id-nav-008 @draft @needs-human-validation @category-supporting
    Scenario: Reject an unauthorized role grant even when submitted directly
      Given I am signed in as an employee with dashboard access but no role management permission in "Harbor Works"
      And the linked employee "Sam Rivera" has no equipment reviewer role in "Harbor Works"
      When I submit a request to grant "Sam Rivera" the equipment reviewer role directly
      Then the role change is denied without disclosing any assignments
      And an authorized administrator still sees no equipment reviewer grant for "Sam Rivera"

    @id-nav-009 @draft @needs-human-validation @category-supporting
    Scenario: Reject an unauthorized role revocation even when submitted directly
      Given I am signed in as an employee with dashboard access but no role management permission in "Harbor Works"
      And the linked employee "Sam Rivera" holds the equipment reviewer role in "Harbor Works"
      When I submit a request to revoke the equipment reviewer role from "Sam Rivera" directly
      Then the role change is denied without disclosing any assignments
      And an authorized administrator still sees the active equipment reviewer grant for "Sam Rivera"

    @id-nav-010 @draft @needs-human-validation @category-supporting
    Scenario: Recheck authority when submitting a role change from an open panel
      Given I have opened workspace roles with permission to manage "Harbor Works"
      And I have selected an active equipment reviewer grant for "Sam Rivera" to revoke
      And I lose permission to manage roles while the panel is open
      When I submit the revocation from the open panel
      Then the role change is denied without disclosing any assignments
      And I see no linked account details, role assignments, grant form or revoke controls
      And an authorized administrator still sees the active equipment reviewer grant for "Sam Rivera"

    @id-nav-011 @draft @needs-human-validation @category-supporting
    Scenario: Return to authorized work after role management access is denied
      Given I am signed in as an employee with dashboard access but no role management permission in "Harbor Works"
      And I have been denied access to workspace roles in "Harbor Works"
      When I follow the return link from the role access message
      Then I reach my dashboard in "Harbor Works" without signing in again
      And I see my work profile without workspace administration actions

    @id-nav-012 @draft @needs-human-validation @category-supporting
    Scenario: Administrative authority in one workspace does not carry into another
      Given I can manage roles in "Harbor Works" but have only employee access in "Pine Studio"
      And "Pine Studio" has active role assignments
      When I open "/settings/workspace-roles" directly in "Pine Studio"
      Then I see that workspace roles are unavailable to me
      And I see no linked account details, role assignments, grant form or revoke controls
      When I return to workspace roles in "Harbor Works"
      Then I can manage the assignments for "Harbor Works" alone
