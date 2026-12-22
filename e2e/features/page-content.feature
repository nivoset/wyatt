@ui
Feature: See the information shown on Wyatt pages
  Each page presents the information relevant to its current user and state. These draft checks describe existing page content, not new business capabilities.

  @id-page-001 @draft @needs-human-validation
  Scenario: See the public home page content
    When I open the page-content view "/" as "a visitor without a workspace host"
    Then the page displays "A clearer home for people operations."
    And the page explains that teams manage people and business operations in an adaptable workspace
    And the page offers "Create a workspace" and "Sign in" actions
    And the page displays the People, Work, and Operations area summaries
    And the page displays the workspace customization message

  @id-page-002 @draft @needs-human-validation
  Scenario: See workspace identity and administrator status on the workspace home page
    Given a signed-in initial administrator is accessing their workspace
    When I open the page-content view "/" as "the initial administrator"
    Then the page displays the workspace name
    And the page displays the primary operating jurisdiction
    And the page identifies the visitor as the initial administrator

  @id-page-003 @draft @needs-human-validation
  Scenario: See an access message when the workspace home page cannot verify access
    Given the signed-in person is not the initial workspace administrator
    When I open the page-content view "/" as "a person without verified workspace access"
    Then the page displays "Workspace access unavailable"
    And the page offers a way to return to sign in

  @id-page-004 @draft @needs-human-validation
  Scenario: See the signed-in test account details on the dashboard
    Given a test account is signed in
    When I open the page-content view "/dashboard" as "a signed-in test account"
    Then the page displays the test account email
    And the page displays the test account role
    And the page offers a sign-out action

  @id-page-005 @draft @needs-human-validation
  Scenario: See a sign-in prompt on the dashboard when signed out
    Given no test account is signed in
    When I open the page-content view "/dashboard" as "a signed-out visitor"
    Then the page displays "Sign in required"
    And the page offers a link to choose a test account

  @id-page-006 @draft @needs-human-validation
  Scenario: See configured sign-in options
    Given sign-in providers are configured
    When I open the page-content view "/login" as "a person starting sign-in"
    Then the page displays "Create a Wyatt account"
    And the page displays the "Sign up with" action for each configured provider

  @id-page-007 @draft @needs-human-validation
  Scenario: See the invitation email verification prompt
    Given I have an invitation session that requires a verified contact email
    When I open the page-content view "/login" as "an invited person who must verify their email"
    Then the page displays "Verify your invitation email"
    And the page explains that I must verify the invitation email before receiving organization access

  @id-page-008 @draft @needs-human-validation
  Scenario: See product areas and organization fit information
    When I open the page-content view "/products" as "a visitor exploring Wyatt"
    Then the page displays "Make the way you work your advantage."
    And the page displays the People, Work, and Operations product areas
    And the page displays the organization-fit groups for small teams, mission-led, multi-team, and public service
    And the page explains how people, responsibilities, and everyday work fit together
    And the page offers a "Create a workspace" action

  @id-page-009 @draft @needs-human-validation
  Scenario: See the product cost comparison information
    When I open the page-content view "/products" as "a visitor comparing product costs"
    Then the page displays pricing snapshots and reported tradeoffs for BambooHR, Rippling, Deel, and Workday
    And the page displays source links for each competitor comparison
    And the page displays that the snapshot was checked November 13, 2026
    And the page explains that listed U.S. prices are qualified by scope, region, headcount, and selected services
    And the page identifies Wyatt pricing as not yet finalized

  @id-page-010 @draft @needs-human-validation
  Scenario: See domain areas and personas in the tracking catalog
    When I open the page-content view "/tracking" as "an authorized staff member viewing the specification catalog"
    Then the page displays the number of specified domain areas
    And the page lists each domain area and its available persona names
    And the page displays the instruction "Pick one to start building"
    And the page displays the Primary, Secondary, Ghost, and Danger button labels

  @id-page-011 @draft @needs-human-validation
  Scenario: See the terms and response choices for a valid candidate offer
    Given a valid candidate offer link is available
    When I open the page-content view "/candidate-offer" as "the invited candidate"
    Then the page displays the offer title, response deadline in UTC, and offer document
    And the page offers Accept offer, Decline offer, and Request changes choices

  @id-page-012 @draft @needs-human-validation
  Scenario: See why a candidate offer link is unavailable
    Given a candidate offer link is invalid, expired, or already used
    When I open the page-content view "/candidate-offer" as "a candidate with an unavailable offer link"
    Then the page displays "Offer link unavailable"
    And the page explains that the link is invalid, expired, or already used
    And the page tells the candidate to contact the recruiter for help

  @id-page-013 @draft @needs-human-validation
  Scenario: See confirmation after a candidate offer response
    When I open the page-content view "/candidate-offer/responded" as "a candidate who responded"
    Then the page displays "Response recorded"
    And the page says the candidate may close the page

  @id-page-014 @draft @needs-human-validation
  Scenario: See the unavailable offer message on the unavailable-offer page
    When I open the page-content view "/candidate-offer/unavailable" as "a candidate with an unavailable offer"
    Then the page displays "Offer link unavailable"
    And the page explains the link is invalid, expired, or already used
    And the page tells the candidate to contact the recruiter for help

  @id-page-015 @draft @needs-human-validation
  Scenario: See the contractor onboarding entry message
    Given contractor access has been authorized for the signed-in person
    When I open the page-content view "/onboarding/contractor" as "an invited contractor"
    Then the page displays "Contractor onboarding"
    And the page says the person has been invited to begin contractor onboarding

  @id-page-016 @draft @needs-human-validation
  Scenario: See the contractor access preparation status
    Given the signed-in person has a verified contact email but contractor access is not ready
    When I open the page-content view "/onboarding/contractor" as "an invited contractor whose access is being prepared"
    Then the page displays "Contractor access is being prepared"
    And the page explains that Wyatt is checking the contractor invitation access

  @id-page-017 @draft @needs-human-validation
  Scenario: See the organization path choices
    Given I am signed in with a verified contact email
    When I open the page-content view "/onboarding/organization" as "a person choosing an organization path"
    Then the page displays "Choose how to continue" and my signed-in email
    And the page offers creating a new organization or joining an existing one
    And the page explains that creating an organization makes me its initial administrator
    And the page explains that joining requires a valid invitation

  @id-page-018 @draft @needs-human-validation
  Scenario: See the required workspace fields
    Given I am signed in with a verified contact email
    When I open the page-content view "/onboarding/organization/create" as "a person creating a workspace"
    Then the page displays "Create your workspace" and my signed-in email
    And the page asks for a workspace name and primary operating jurisdiction

  @id-page-019 @draft @needs-human-validation
  Scenario: See the invitation requirement when joining an organization
    Given I am signed in with a verified contact email
    When I open the page-content view "/onboarding/organization/join" as "a person joining an organization"
    Then the page displays "Continue with an invitation"
    And the page explains that a valid invitation is required to join
    And the page explains how to continue from the invitation link

  @id-page-020 @draft @needs-human-validation
  Scenario: See connected-provider status for my account
    Given I am signed in with connected and unconnected providers
    When I open the page-content view "/settings/connected-accounts" as "a signed-in account holder"
    Then the page displays "Connected accounts" and my email address
    And the page displays whether each configured provider is connected
    And the page offers a link action only for unconnected providers
    And the page explains that linking requires completing the provider flow
    And the page offers a way to continue to organization setup
    And the page offers a sign-out action

  @id-page-021 @draft @needs-human-validation
  Scenario: See the sign-in prompt on the workspace home page
    Given no account is signed in
    When I open the page-content view "/" as "a signed-out workspace visitor"
    Then the page displays "Sign in required"
    And the page offers a link to sign in with GitHub or Discord

  @id-page-022 @draft @needs-human-validation
  Scenario: See the email verification prompt on the workspace home page
    Given the signed-in account has no verified contact email
    When I open the page-content view "/" as "a workspace visitor who must verify their email"
    Then the page displays "Verify your contact email"
    And the page explains that a contact email must be verified before accessing the workspace

  @id-page-023 @draft @needs-human-validation
  Scenario: See the sign-in prompt before choosing an organization path
    Given no account is signed in
    When I open the page-content view "/onboarding/organization" as "a signed-out visitor"
    Then the page displays "Sign in required"
    And the page offers a link to sign in with GitHub or Discord

  @id-page-024 @draft @needs-human-validation
  Scenario: See the sign-in prompt before creating a workspace
    Given no account is signed in
    When I open the page-content view "/onboarding/organization/create" as "a signed-out visitor"
    Then the page displays "Sign in required"
    And the page offers a link to sign in with GitHub or Discord

  @id-page-025 @draft @needs-human-validation
  Scenario: See the email verification requirement before creating a workspace
    Given I am signed in without a verified contact email
    When I open the page-content view "/onboarding/organization/create" as "a person creating a workspace"
    Then the page displays "Verify your contact email"
    And the page explains that a contact email must be verified before creating a workspace
    And the page offers a contact email verification form

  @id-page-026 @draft @needs-human-validation
  Scenario: See why required workspace information must be corrected
    Given I have submitted a workspace form with missing required information
    When I open the page-content view "/onboarding/organization/create" as "a person correcting workspace details"
    Then the page displays an error that asks for both a workspace name and primary operating jurisdiction

  @id-page-027 @draft @needs-human-validation
  Scenario: See a recovery message when workspace creation fails
    Given workspace creation has failed
    When I open the page-content view "/onboarding/organization/create" as "a person retrying workspace creation"
    Then the page displays "Wyatt could not create this workspace. Try again."

  @id-page-028 @draft @needs-human-validation
  Scenario: See the sign-in prompt before continuing with an organization invitation
    Given no account is signed in
    When I open the page-content view "/onboarding/organization/join" as "a signed-out visitor"
    Then the page displays "Sign in required"
    And the page offers a link to sign in with GitHub or Discord

  @id-page-029 @draft @needs-human-validation
  Scenario: See the email verification requirement before continuing with an invitation
    Given I am signed in without a verified contact email
    When I open the page-content view "/onboarding/organization/join" as "a person continuing with an invitation"
    Then the page displays "Verify your contact email"
    And the page explains that a contact email must be verified before continuing with an invitation
    And the page offers a contact email verification form

  @id-page-030 @draft @needs-human-validation
  Scenario: See the sign-in prompt before contractor onboarding
    Given no account is signed in
    When I open the page-content view "/onboarding/contractor" as "a signed-out visitor"
    Then the page displays "Sign in required"
    And the page explains to sign in with the account that received the contractor invitation

  @id-page-031 @draft @needs-human-validation
  Scenario: See the email verification requirement before contractor onboarding
    Given I am signed in without a verified contact email
    When I open the page-content view "/onboarding/contractor" as "an invited contractor"
    Then the page displays "Verify your contact email"
    And the page explains that contact email verification is required before entering contractor onboarding

  @id-page-032 @draft @needs-human-validation
  Scenario: See an access error when contractor membership cannot be verified
    Given Wyatt cannot verify the signed-in person's contractor access
    When I open the page-content view "/onboarding/contractor" as "a person with unverified contractor access"
    Then the page displays "Contractor access unavailable"
    And the page displays an alert that Wyatt could not verify contractor onboarding access
    And the page offers a way to return to sign in

  @id-page-033 @draft @needs-human-validation
  Scenario: See the sign-in prompt on connected accounts
    Given no account is signed in
    When I open the page-content view "/settings/connected-accounts" as "a signed-out visitor"
    Then the page displays "Sign in required"
    And the page explains that I must sign in before managing connected accounts

  @id-page-035 @draft @needs-human-validation
  Scenario: See recovery guidance when contractor access checking times out
    Given contractor access is still unavailable after repeated checks
    When I open the page-content view "/onboarding/contractor" as "an invited contractor whose access check timed out"
    Then the page displays that access is taking longer than expected
    And the page offers a "Check access again" action

  @id-page-034 @draft @needs-human-validation
  Scenario Outline: See a useful explanation when sign-in cannot continue
    Given the sign-in page receives the error code "<error_code>"
    When I open the page-content view "/login" as "a person who could not complete sign-in"
    Then the page displays the recovery message "<message>"

    Examples:
      | error_code                     | message                                                                                         |
      | access_denied                  | Sign-in was cancelled. Choose a provider to try again.                                          |
      | invitation-invalid             | This contractor invitation is invalid or expired. Ask the organization for a new invitation.    |
      | invitation-contact-email-required | Verify your contact email before continuing from the invitation.                             |
      | invitation-email-mismatch      | Your verified contact email must match the invitation email. Verify that address below to continue. |
      | provider-error                 | Sign-in could not be completed. Choose a provider to try again.                                 |
  @id-page-036 @draft @needs-human-validation
  Scenario: Send signed-in members from the public home to their dashboard
    Given an organization member is signed in
    When I open the page-content view "/" as "a signed-in organization member"
    Then the page redirects to "/dashboard"
    And the page does not display prospect advertising

  @id-page-037 @draft @needs-human-validation
  Scenario: Send signed-in members away from prospect product marketing
    Given an organization member is signed in
    When I open the page-content view "/products" as "a signed-in organization member"
    Then the page redirects to "/dashboard"
    And the page does not display prospect advertising

  @id-page-038 @draft @needs-human-validation
  Scenario: Keep the internal tracking catalog unavailable to customers
    Given an organization member is signed in
    When I open the page-content view "/tracking" as "a signed-in customer"
    Then the page does not display the internal tracking catalog
