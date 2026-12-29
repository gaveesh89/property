# Proposed renter journey for review

> Historical design proposal. See [project status](PROJECT_STATUS.md) for the implemented journeys and open questions.

## Where the current flow loses direction

A renter can choose three routes, pick a favourite, and still have to answer questions about every selected route before reaching the first one. Someone who chooses a new build first can be asked about buying their current home on the very next screen. Someone who only wants to see the cost of buying can be asked when they might buy and whether they have spoken to their landlord before seeing a single figure. The questions have a use for the team, but their timing makes the renter do work for an outcome they have yet to choose.

## The opening screen

**What would you like to work out today?** Show three choices. The explanation under each tells the renter what they will leave with. Choosing one opens it immediately.

| Choice | What the renter sees before choosing |
|---|---|
| Could I buy the home I rent? | See what buying could cost upfront and each month, alongside rent. You can explore privately. |
| Could I rent first and buy later? | Tell us where and when you would consider this. We can save your preferences for a future proposal. |
| I’m interested in a new-build home | Register the area and move window you want. The pilot currently has no new-build homes to browse. |

One choice starts this visit. A renter can add another interest later under the same verified email. Existing renters keep their saved routes and first preference. Choosing something to explore today only changes their saved first preference if they explicitly ask.

## Walkthrough A · Maya wants to understand the cost of buying her flat

1. **Maya selects “Could I buy the home I rent?”** She lands directly on a worked example with rent, assumed purchase price and assumed deposit visible together. The pilot uses illustrative figures. Her postcode alone cannot establish her flat’s value. She can change the supported assumptions or simply read the example. A full address, contact details and a conversation with her landlord can all wait.
2. **She sees “What would buying change for me?”** Put cash needed at purchase first, then monthly ownership costs beside monthly rent, including the difference in pounds. Put the deposit and fees breakdown beside the upfront figure. Name costs left out of the example. Mortgage principal repaid, five- and ten-year scenarios, and an optional hypothetical lower price sit under “How the figures were worked out”. A renter can understand the first answer without opening those details.
3. **She decides whether to go further.** Put “Finish privately” and “Explore buying this home” immediately below the result. Above the first button, say “Closing this estimate clears your figures.” If she finishes, show “Your estimate is closed.” That completes the journey. A quieter “Come back later” link explains that a return visit starts a fresh estimate. Any reminder is a separate choice.
4. **If she chooses to explore buying, ask what she wants to happen.** “Ask the team a question” opens a question for the team to answer privately. “Request a private check for my home” explains who can see the address and asks for the exact dwelling, including the unit where relevant. “Share a sign-up link myself” gives her a neutral landlord link to copy. She can do that immediately. Only an explicit, separate request to approach the landlord starts the founder’s approach workflow.
5. **Verify only when the chosen action needs a private record or a reply.** Above the email field, echo the action, for example “Verify your email to request a private check for Flat 2.” Collect first name, email, age confirmation and privacy acceptance together, with marketing optional and unticked. After verification, return directly to a receipt for that action. For a check, say “Your private check has been requested. Only the team reviews the address. You can cancel it here.” Every requester sees the same receipt regardless of whether another registration exists. For help, confirm who will reply and where. Show a response time only once the team has set one.

If Maya later receives an authorised proposal, its invitation opens the actual terms directly. Lead with what the owner proposes, how the price is set, when Maya needs to act, and what action is due. She can compare costs using those terms, ask a question, say the timing does not work, decline, or express interest in discussing. Before sharing contact details, show the specific proposal, recipient and details to disclose, then ask separately for permission. A material change requires a fresh decision.

## Walkthrough B · Rent first, potentially buy later

Start with “Would you want to do this in the home you rent now, another home, or either?” This answer changes the rest of the screen. For the current home, ask when the renter might be ready to consider buying. For another home, ask where and when they could move, and whether they are open to moving if that is still unclear. For “either”, collect both sets once and label move timing and purchase timing distinctly. A private address check is an optional next action for the current home.

End with a readable summary such as “You’d consider moving to North London this summer and discussing a purchase after two years.” Let the renter edit it or choose **Save my rent-first preferences**. After verification, show what was saved and explain that a specific home requires a willing owner and proposed terms. The renter can finish here or add another interest.

## Walkthrough C · New-build interest

Ask “Where would you like to live, and when would you want to move?” on one screen. Offer a skippable budget band underneath. Repeat the area and move window in an editable summary with **Register my new-build interest**. After verification, confirm the preference and explain that the team has recorded demand for that area. The receipt includes one link to update or withdraw the interest. Showing availability on the opening screen lets renters decide whether registering demand is worth their time.

## Return visits and repeated questions

Open a private return link on the renter’s saved interests and outstanding requests. Show the next available action alongside each, such as “Open a fresh estimate”, “Cancel my private check”, or “Review the owner’s proposal”. Editing one answer returns to the summary for that interest. Reuse verified contact details. When another route asks for an area already supplied, offer that area as an editable suggestion. Keep private calculator inputs out of the saved profile.

Move “Have you discussed a sale with your landlord?” into the optional help or approach conversation, where the answer changes the team’s response. Remove the up-front route ranking and the generic “Register my interest” button on paths where a more precise action is available.

## Decision before build

This proposal moves the private estimate ahead of email verification. That changes the pilot’s current acquisition and measurement sequence. Anonymous visitors can leave with an answer. Verified demand begins when someone saves an interest or requests an action. Public example usage would continue to be outside the verified-user dashboard denominator.

For a walkthrough before implementation, ask a renter to find the upfront and monthly comparison, then finish privately. Ask a second renter to request a private check and explain who will hear from the team. Ask a third to register new-build interest and explain what they now have. Their answers should reveal whether the outcome and privacy choices are clear without coaching.
