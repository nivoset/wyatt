import { Given, Then, When } from "../../support/fixtures";

function needsImplementation(step: string, argumentCount = 0) {
  const fail = async () => {
    throw new Error(`Dashboard behavior still needs implementation: ${step}`);
  };
  if (argumentCount === 1) return async ({}, _value: string) => fail();
  return fail;
}

Given("my workspace has a shared default dashboard layout", needsImplementation("shared workspace dashboard default"));
When("I open my dashboard", needsImplementation("open the personal dashboard"));
Then("I see the widgets in the workspace default layout", needsImplementation("display workspace default widgets"));
Given("I can view my own time-off requests", needsImplementation("authorized personal time-off widget"));
Given("I have no permission to view equipment approvals", needsImplementation("lack of equipment-approval permission"));
Given("I already have widgets on my dashboard", needsImplementation("existing personal dashboard widgets"));
When("I open the available-widget list", needsImplementation("open available widgets"));
Then("I can find {string}", needsImplementation("find an available widget", 1));
Then("I cannot add {string}", needsImplementation("deny unauthorized widget addition", 1));
When("I add {string}", needsImplementation("add a widget", 1));
Then("it appears on my dashboard", needsImplementation("show added widget"));
Then("my existing widgets remain", needsImplementation("preserve existing widgets"));
Given("{string} is on my dashboard", needsImplementation("existing personal widget", 1));
When("I remove {string} from my dashboard", needsImplementation("remove a personal widget", 1));
Then("{string} is no longer on my dashboard", needsImplementation("hide removed widget", 1));
Then("{string} remains available to add", needsImplementation("keep removed widget available", 1));
Given("another person in my workspace has a customized dashboard", needsImplementation("other person's custom layout"));
When("I add {string} to my dashboard", needsImplementation("add a personal widget", 1));
Then("the other person's dashboard is unchanged", needsImplementation("isolate another person's layout"));
Then("the workspace default dashboard is unchanged", needsImplementation("preserve workspace default"));
Given("I have a time-off request awaiting review", needsImplementation("existing time-off business record"));
When("I add or remove a widget on my dashboard", needsImplementation("personalize dashboard"));
Then("the time-off request remains unchanged", needsImplementation("preserve business record"));
Given("I have a personal dashboard layout that differs from the workspace default", needsImplementation("existing personal layout"));
When("a workspace administrator changes the default dashboard layout", needsImplementation("change workspace default layout"));
Then("my personal dashboard layout remains unchanged", needsImplementation("preserve existing personal layout"));
Given("my permission to view equipment approvals is removed", needsImplementation("permission removed after widget was added"));
Then("{string} is not available to me", needsImplementation("hide newly unauthorized widget", 1));
Then("I cannot view equipment approval details", needsImplementation("deny access to equipment approval details"));
