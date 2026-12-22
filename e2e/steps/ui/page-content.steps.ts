import { Given, Then, When } from "../../support/fixtures";

function needsImplementation(step: string, argumentCount = 0) {
  const fail = async () => {
    throw new Error(`Page-display step still needs implementation: ${step}`);
  };
  if (argumentCount === 1) return async ({}, _value: string) => fail();
  if (argumentCount === 2) return async ({}, _first: string, _second: string) => fail();
  return fail;
}

Given("a signed-in initial administrator is accessing their workspace", needsImplementation("workspace administrator page state"));
Given("the signed-in person is not the initial workspace administrator", needsImplementation("unauthorized workspace page state"));
Given("a test account is signed in", needsImplementation("signed-in test account page state"));
Given("no test account is signed in", needsImplementation("signed-out test account page state"));
Given("sign-in providers are configured", needsImplementation("configured sign-in provider page state"));
Given("I have an invitation session that requires a verified contact email", needsImplementation("invitation email-verification page state"));
Given("a valid candidate offer link is available", needsImplementation("valid candidate-offer page state"));
Given("a candidate offer link is invalid, expired, or already used", needsImplementation("unavailable candidate-offer page state"));
Given("contractor access has been authorized for the signed-in person", needsImplementation("authorized contractor-onboarding page state"));
Given("the signed-in person has a verified contact email but contractor access is not ready", needsImplementation("pending contractor-access page state"));
Given("I am signed in with a verified contact email", needsImplementation("signed-in account with verified email page state"));
Given("I am signed in with connected and unconnected providers", needsImplementation("connected-account page state"));
Given("no account is signed in", needsImplementation("signed-out page state"));
Given("the signed-in account has no verified contact email", needsImplementation("workspace with unverified contact email state"));
Given("I am signed in without a verified contact email", needsImplementation("signed-in account with unverified contact email state"));
Given("I have submitted a workspace form with missing required information", needsImplementation("invalid workspace form submission state"));
Given("workspace creation has failed", needsImplementation("workspace creation failure state"));
Given("Wyatt cannot verify the signed-in person's contractor access", needsImplementation("contractor access verification failure state"));
Given("the sign-in page receives the error code {string}", needsImplementation("sign-in page error state", 1));
Given("contractor access is still unavailable after repeated checks", needsImplementation("contractor invitation access timeout state"));
Given("an organization member is signed in", needsImplementation("organization-authenticated member state"));

When("I open the page-content view {string} as {string}", needsImplementation("open route in the named user state", 2));
Then("the page redirects to {string}", needsImplementation("signed-in direct-route redirect", 1));
Then("the page does not display prospect advertising", needsImplementation("signed-in route excludes prospect advertising"));
Then("the page does not display the internal tracking catalog", needsImplementation("internal catalog is unavailable to customers"));

Then(/^the page (?:displays|offers|explains|says|asks for|identifies|lists|tells) .+$/, needsImplementation("assert displayed page content"));
