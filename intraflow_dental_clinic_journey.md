# IntraFlow in Real Life: A Dental Clinic's WhatsApp Journey

> **Illustrative example:** A fictional dental clinic uses IntraFlow to organise patient conversations, appointment requests, reminders and follow-ups through WhatsApp. The workflow is a demonstration—not a claim about a real customer or measured results.

## The story

**Before:** Reception staff answer every WhatsApp message manually, search the appointment diary, remember to send reminders and try to follow up after treatment.

**With IntraFlow:** Incoming messages enter a visible workflow. The clinic can automate routine steps, let staff handle clinical or sensitive questions, and inspect what happened.

## The patient journey

```mermaid
flowchart TD
    A["Patient sends WhatsApp message<br/>“Can I book a dental cleaning?”"] --> B["IntraFlow receives message"]
    B --> C["Check intent and clinic hours"]
    C --> D{"Routine appointment request?"}
    D -- "Yes" --> E["Offer available appointment slots"]
    D -- "Needs staff" --> H["Assign to reception team"]
    E --> F["Patient confirms a slot"]
    F --> G["Create booking / notify clinic"]
    G --> I["Send appointment confirmation"]
    I --> J["Send reminder before visit"]
    J --> K["Patient visits clinic"]
    K --> L["Staff marks appointment completed"]
    L --> M["Send after-visit care information<br/>approved by clinic"]
    M --> N["Invite feedback / offer rebooking"]
```

## Full timeline: one patient, one connected experience

| When | What the patient sees | What IntraFlow does | Benefit to the clinic |
|---|---|---|---|
| Day 1 · 9:05 AM | “Hi, can I book a cleaning?” | Receives the message and identifies an appointment request. | No need to manually sort every incoming message. |
| 9:06 AM | “Certainly. Would morning or afternoon suit you?” | Checks the configured booking options and asks for the missing preference. | Collects booking details consistently. |
| 9:08 AM | “Tomorrow afternoon.” | Offers only slots supplied by the clinic's booking system or staff. | Avoids inventing availability. |
| 9:10 AM | “3:30 PM works.” | Requests confirmation and sends the booking request to the approved calendar/clinic process. | Reception can see the request and confirm the appointment. |
| 9:11 AM | “Your appointment is confirmed for tomorrow at 3:30 PM.” | Sends confirmation only after the booking is successfully confirmed. | Fewer manual confirmation messages. |
| Day 2 · Before visit | Appointment reminder. | Sends a configured reminder; patient can ask to reschedule or speak to reception. | Helps reduce forgotten appointments. |
| Day 2 · At clinic | Patient checks in with reception. | Staff updates the appointment status in the clinic's system. | The workflow has a clear hand-off to people. |
| After visit | Clinic-approved care instructions and contact details. | Sends only content approved by the clinic; clinical questions go to staff. | Consistent follow-up without pretending to provide a diagnosis. |
| Next day | “How was your visit?” | Requests optional feedback and routes negative or sensitive replies to staff. | The clinic can respond to issues promptly. |
| 6 months later | “Would you like to schedule your routine check-up?” | Sends a reminder only if the clinic's policy and patient consent allow it. | Supports ongoing patient relationships. |

## What the visitor should see on the website

Build this as a scroll-led interactive story:

1. **The incoming message:** A WhatsApp conversation slides into view: “Can I book a dental cleaning?”
2. **The workflow wakes up:** A trigger node lights up and a connector draws toward an intent-check node.
3. **The decision:** A “Routine appointment?” condition splits into two paths. The booking path is highlighted; the staff hand-off remains visible.
4. **The booking:** Appointment options appear, the patient chooses a slot, and a confirmation appears only after the booking step succeeds.
5. **The reminder:** A timeline marker advances to the next day and a reminder message flies into the chat.
6. **The human moment:** The patient arrives; a staff member marks the visit complete. Show a clear human hand-off rather than implying the bot handles clinical care.
7. **The follow-up:** Approved care information, optional feedback and a consent-based future reminder appear.
8. **The outcome:** The full journey compresses into one visual: **Message → Booking → Reminder → Visit → Follow-up**.

## Motion and interaction notes

- Keep the WhatsApp conversation on one side and the workflow/trace on the other on desktop.
- On scroll, highlight the matching workflow node as each timeline event appears.
- Animate message arrival with a short slide-and-fade; draw workflow connectors with SVG.
- Show a timestamp and a small status such as `Received`, `Waiting for confirmation`, `Confirmed`, or `Handed to staff`.
- Add a replay button so visitors can watch the journey again.
- On mobile, stack the conversation and workflow into compact vertical scenes. Do not force a wide workflow canvas onto a phone.
- Respect `prefers-reduced-motion`; the complete story must remain understandable without animation.

## Important product and safety boundaries

- This is an appointment and communication workflow, **not an AI doctor**.
- Never diagnose, prescribe, interpret symptoms, or promise a clinical outcome.
- Urgent symptoms, clinical questions, complaints and uncertain cases must be routed to the clinic's human team or the clinic's approved emergency guidance.
- Use only real availability from the clinic's configured calendar or staff. Never fabricate appointment slots.
- Send reminders and follow-ups according to the clinic's consent, privacy policy and applicable rules.
- Use fictional patient details in the website demo.

## The message to leave with the visitor

**“Your clinic stays focused on patients. IntraFlow helps keep the conversations, appointments and follow-ups organised.”**

CTA: **Watch the interactive demo** · **Create your workspace**
