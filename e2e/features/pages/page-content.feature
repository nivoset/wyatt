@ui
Feature: Web page content
  These scenarios describe the visible content of the current web routes for human review.

  @id-page-001 @draft @needs-human-validation @category-supporting
  Scenario: Review a valid candidate offer
    When I open a valid, unused candidate offer link
    Then I see the offer title, its document text, and the UTC response deadline
    And I can choose Accept offer, Decline offer, or Request changes

  @id-page-002 @draft @needs-human-validation @category-supporting
  Scenario: Confirm that an offer response was recorded
    When I open the candidate offer response confirmation page
    Then I see the heading "Response recorded"
    And I see that my response has been recorded and I may close the page

  @id-page-003 @draft @needs-human-validation @category-supporting
  Scenario: See the candidate offer unavailable page
    When I open the candidate offer unavailable page
    Then I see the heading "Offer link unavailable"
    And I am told the link is invalid, expired, or already used and to contact the recruiter

  @id-page-004 @draft @needs-human-validation @category-supporting
  Scenario: See the login provider choices
    When I open the login page without an invitation email verification prompt
    Then I see the heading "Create a Wyatt account" and a prompt to choose a provider
    And I see a sign-up button for each configured provider

  @id-page-005 @draft @needs-human-validation @category-supporting
  Scenario: See contractor onboarding access pending
    Given I am signed in with a verified contact email for a workspace
    And my contractor membership has not yet been prepared
    When I open contractor onboarding
    Then I see "Contractor access is being prepared"
    And I see that Wyatt is checking my invitation access

  @id-page-006 @draft @needs-human-validation @category-supporting
  Scenario: See the organization path choices
    Given I am signed in to Wyatt
    When I open organization onboarding
    Then I see "Choose how to continue" and my signed-in email
    And I see choices to create a new organization or join an existing organization

  @id-page-007 @draft @needs-human-validation @category-supporting
  Scenario: See the organization creation form
    Given I am signed in with a verified contact email
    When I open the create organization page
    Then I see "Create your workspace" and my signed-in email
    And I see required fields for workspace name and primary operating jurisdiction

  @id-page-008 @draft @needs-human-validation @category-supporting
  Scenario: See the invitation guidance for joining an organization
    Given I am signed in with a verified contact email
    When I open the join organization page
    Then I see "Continue with an invitation"
    And I am told that a valid invitation is required and shown a link to choose another organization path

  @id-page-009 @draft @needs-human-validation @category-supporting
  Scenario: Review the public Wyatt landing page
    When I open the root page on a public host
    Then I see "A clearer home for people operations."
    And I see "Create a workspace", "Try the demo", "Sign in" and "Explore product areas"

  @id-page-010 @draft @needs-human-validation @category-supporting
  Scenario: Review the workspace home page
    When I open the root page on a workspace host as its initial administrator
    Then I see the workspace name and primary operating jurisdiction
    And I see that I am the initial administrator
    And I see "Open dashboard" and "Manage workspace roles"

  @id-page-011 @draft @needs-human-validation @category-supporting
  Scenario: Review connected account settings
    Given I am signed in and open connected accounts
    Then I see "Connected accounts" and my signed-in email
    And I see each configured provider marked connected or not connected, with a link action for unconnected providers
    And I see a link to organization setup and a sign-out action

  @id-page-012 @draft @needs-human-validation @category-supporting
  Scenario: Review the live workspace dashboard
    Given I am signed in with an employee profile for a designer in Leeds
    And I can view my own time-off requests but cannot review equipment requests
    When I open the dashboard on its workspace host
    Then "My work profile" shows my designer job title and Leeds work location
    And I see "My time off" and a link to "Connected accounts"
    And I do not see an equipment approval queue

  @id-page-013 @draft @needs-human-validation @category-supporting
  Scenario: Review the tracking catalog
    When I open the tracking page
    Then I see a link back to public home, the "Wyatt" heading, and the number of specified domain areas
    And I see one card per domain area listing its feature names
    And I see the Primary, Secondary, Ghost and Danger sample buttons

  @id-page-014 @draft @needs-human-validation @category-supporting
  Scenario: Review the interactive Wyatt demo
    When I open the demo page without an account
    Then I see the heading "See how work moves through Wyatt." and the sample-data introduction
    And I see the Harbor Works walkthrough with a "View as" group and time-off request status

  @id-page-015 @draft @needs-human-validation @category-supporting
  Scenario: Review the Wyatt product overview
    When I open the products page
    Then I see "Make the way you work your advantage." and links to create a workspace and explore product areas
    And I see People, Work, and Operations, organization-fit examples, the factors affecting cost, and the closing workspace call to action

  @id-page-016 @draft @needs-human-validation @category-supporting
  Scenario: Review workspace role settings
    Given I am signed in and authorized to manage workspace roles
    When I open workspace role settings
    Then I see "Workspace roles" and the explanation that roles manage dashboard access for linked accounts
    And I see fields for a linked workforce account ID and a role under "Grant a role"
    And I see "Active assignments"
