@ui
Feature: Choose the widgets on my workspace dashboard
  Each workspace supplies a default layout. My choices apply only to me in that workspace.

  Background:
    Given I am signed in to "Harbor Works" with dashboard access

  Rule: A layout never grants access to work

    @id-widget-001 @draft @needs-human-validation @category-supporting
    Scenario: Start with the permitted part of the shared layout
      Given I have no personal layout in "Harbor Works"
      And the default contains "My time off" and "Equipment approval queue"
      And I can view my own time-off requests but cannot view equipment approvals
      When I open my dashboard
      Then I see "My time off"
      And I see neither "Equipment approval queue" nor its pending count

    @id-widget-002 @draft @needs-human-validation @category-supporting
    Scenario: Discover and add an authorized widget
      Given I can view my own time-off requests
      And I have no permission to view equipment approvals
      And my dashboard shows only "My work profile" as a widget
      When I open the available-widget list
      Then I can find "My time off"
      And "Equipment approval queue" is unavailable to add
      When I add "My time off"
      Then my dashboard shows both "My time off" and "My work profile"

    @id-widget-003 @draft @needs-human-validation @category-supporting
    Scenario: An open widget list cannot bypass a permission change
      Given "Equipment approval queue" is available in my open widget list
      And my equipment review access is revoked while the list is open
      When I try to add "Equipment approval queue"
      Then I learn that the widget is no longer available
      And my layout remains unchanged
      And I see no equipment requests or approval counts

    @id-widget-004 @draft @needs-human-validation @category-supporting
    Scenario: Stop showing a saved widget after access is revoked
      Given my personal dashboard shows "Equipment approval queue" and "My time off"
      And I lose only my equipment review access
      When I reopen my dashboard
      Then I still see "My time off"
      And I see neither "Equipment approval queue" nor its requests or pending count

    @id-widget-005 @draft @needs-human-validation @category-supporting
    Scenario: Count only requests assigned to me in this workspace
      Given I can read equipment requests assigned to me
      And the only pending requests in "Harbor Works" are a laptop assigned to me and a monitor assigned to Jo
      And a phone request is assigned to me in another workspace
      When I add "Equipment approval queue"
      Then the queue shows one pending request for the laptop
      And neither the monitor nor the phone appears

  Rule: Personal edits change only the layout for this account and workspace

    @id-widget-006 @draft @needs-human-validation @category-supporting
    Scenario: Keep an added widget on a later visit
      Given "My time off" is available to add and absent from the workspace default
      When I add "My time off"
      And I sign out and return to "Harbor Works" with the same account
      Then my dashboard still shows "My time off"

    @id-widget-007 @draft @needs-human-validation @category-supporting
    Scenario: Remove a default widget without losing another widget
      Given my dashboard inherits "My time off" and "My work profile" from the default
      When I remove "My time off"
      And I reopen my dashboard
      Then I see "My work profile" without "My time off"
      And "My time off" is available to add again

    @id-widget-008 @draft @needs-human-validation @category-supporting
    Scenario: Removing and restoring a widget leaves work intact
      Given "My time off" shows my only request for April 12 and 13, 2027 as pending review
      When I remove "My time off"
      And I add "My time off" again
      Then I see the same request for April 12 and 13, 2027 still pending review
      And there are no additional requests

    @id-widget-009 @draft @needs-human-validation @category-supporting
    Scenario: Leave another member's dashboard and the shared default intact
      Given Jo and I both inherit the default widget "My time off"
      When I remove "My time off" from my dashboard
      Then Jo still sees "My time off" on reopening the dashboard
      And "My time off" remains in the workspace default

    @id-widget-010 @draft @needs-human-validation @category-supporting
    Scenario: Keep my choices separate across workspaces
      Given my dashboards in "Harbor Works" and "Pine Studio" both show "My time off"
      When I remove "My time off" in "Harbor Works"
      And I open my dashboard in "Pine Studio"
      Then I still see "My time off" in "Pine Studio"
      And it remains absent when I return to "Harbor Works"

  Rule: Proposed default changes apply only to members still using the default

    @id-widget-011 @draft @needs-human-validation @category-supporting
    Scenario: Follow an updated default without personal edits
      Given I use the shared layout containing only "My work profile"
      And I can view my own time-off requests
      When an authorized editor adds "My time off" to the workspace default
      Then on my next visit I see both "My work profile" and "My time off"

    @id-widget-012 @draft @needs-human-validation @category-supporting
    Scenario: Preserve personal choices when the default changes
      Given my personal layout contains only "My time off"
      And I can also view "Equipment approval queue"
      When an authorized editor replaces the default "My time off" with "Equipment approval queue"
      Then on my next visit my only widget is still "My time off"

    @id-widget-013 @draft @needs-human-validation @category-supporting
    Scenario: Apply a later workspace default to an empty dashboard
      Given my only widget is "My time off"
      And I can view "My work profile"
      When I remove "My time off"
      And an authorized editor adds "My work profile" to the default
      And I reopen my dashboard
      Then I see "My work profile"
      And "My time off" remains available to add

    @id-widget-017 @draft @needs-human-validation @category-supporting
    Scenario: Keep an empty dashboard after an unchanged default save
      Given my personal layout is empty and the default contains only "My work profile"
      When an authorized editor saves the unchanged default
      Then my dashboard remains empty

  Rule: A member can reach widget choices even when no widgets are visible

    @id-widget-014 @draft @needs-human-validation @category-supporting
    Scenario: Rebuild an empty dashboard using the keyboard
      Given my personal layout is empty and I can view my own time-off requests
      When I open the available-widget list from the empty dashboard using the keyboard
      And I choose "My time off" using the keyboard
      Then I can reach "My time off" on my dashboard without a pointer
      And I can tell that the widget was added

    @id-widget-015 @draft @needs-human-validation @category-supporting
    Scenario: Find authorized work again when review access returns
      Given I removed "Equipment approval queue" from my personal layout before losing review access
      And no equipment widget or request count is visible to me
      When my equipment review permission is restored
      And I return to the dashboard with one newly assigned laptop request
      Then the queue remains absent from my personal layout
      When I open the available-widget list
      Then I can find "Equipment approval queue"
      When I add "Equipment approval queue"
      Then I see only the newly assigned laptop request

    @id-widget-016 @draft @needs-human-validation @category-supporting
    Scenario: Rediscover a saved widget after a temporary loss of access
      Given my saved "Equipment approval queue" was hidden when I lost permission
      And a previously assigned request has since moved to another reviewer
      When my equipment review permission is restored
      And I open the available-widget list
      Then I can tell whether "Equipment approval queue" is already on my dashboard
      And I can reach the queue from the list without creating a duplicate widget
      And the reassigned request is absent from the queue and its count
