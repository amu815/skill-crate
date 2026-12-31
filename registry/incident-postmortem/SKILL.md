---
name: incident-postmortem
description: Author blameless production incident postmortems and outage reviews with a UTC timeline, quantified customer impact, systemic contributing factors, detection gaps, and owned follow-up tasks.
---

# Incident Postmortem

## When to Use

Use after a production outage, SLO latency or error breach, data-integrity bug, security event, or serious near-miss is mitigated and needs a blameless technical retrospective and remediation plan.

## Workflow

1. **Quantify customer impact**: Record start, detection, mitigation, and resolution times in `UTC`. Compute total duration, affected services and regions, failed request counts or rates, impacted tenants, and SLO error-budget burn or data loss.
2. **Build a factual UTC timeline**: Compile chronological `YYYY-MM-DD HH:MM UTC` entries from deploy logs, metric charts, paging alerts, and commands. Mark impact onset, alert fire, trigger discovery, mitigation rollout, and full recovery.
3. **Trace trigger and contributing factors**: Separate the proximate technical trigger from systemic architecture, config validation, capacity, retry-storm, or deploy guard gaps that permitted user impact. Ask how the system allowed the fault rather than blaming operators.
4. **Measure detection and response gaps**: Compute Time-to-Detect (`TTD`) and Time-to-Mitigate (`TTM`). Note effective signals alongside silent or late alerts and rollback friction.
5. **Assign owned action items**: Turn each systemic gap into a bounded task tagged `Prevent`, `Detect`, or `Mitigate` with one team/role owner, acceptance check, and due date.

## Guardrails & Verification

- Keep framing blameless: never cite "human error" as root cause or single out individuals; focus on automated safeguards and system design.
- Separate telemetry-verified facts from open hypotheses, logging unconfirmed questions explicitly.
- Reject vague pledges like "be careful" or "add monitoring"; require concrete code, alert, test, or runbook deliverables.

## Output Format

- **Impact Summary**: Severity, `UTC` window, `TTD`/`TTM`, traffic/error impact, and two-sentence cause + fix summary.
- **UTC Timeline**: Chronological `HH:MM UTC` table from trigger to full recovery.
- **Trigger & Contributing Factors**: Proximate fault plus systemic design, test, or rollout gaps.
- **Detection & Mitigation Review**: What worked and where alerting or response lagged.
- **Action Items**: Table with `ID`, `Type (Prevent/Detect/Mitigate)`, `Deliverable`, `Owner`, and `Due Date`.
