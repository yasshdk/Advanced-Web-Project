# Rio Cinema — Test Results and Evidence

## 1. Purpose

This document records the actual outcomes of tests executed against Rio Cinema. It complements `TEST-PLAN.md`, which defines the test cases and expected behaviour.

**Important:** Do not mark a test as passed until it has actually been executed and its result verified.

## 2. Test Execution Summary

The following table represents the initial test-tracking baseline. It is not evidence that the tests have been executed.

| Test category              | Planned tests | Passed | Failed | Blocked | Not tested |
| -------------------------- | ------------: | -----: | -----: | ------: | ---------: |
| Guest User                 |            25 |      0 |      0 |       0 |         25 |
| Registered User            |            25 |      0 |      0 |       0 |         25 |
| Cashier                    |            14 |      0 |      0 |       0 |         14 |
| Admin                      |            23 |      0 |      0 |       0 |         23 |
| Private Screening Customer |            30 |      0 |      0 |       0 |         30 |
| Cross-role and system      |            10 |      0 |      0 |       0 |         10 |
| **Total**                  |       **127** |  **0** |  **0** |   **0** |    **127** |

Update these totals as tests are executed.

## 3. Status Definitions

| Status     | Meaning                                                                                 |
| ---------- | --------------------------------------------------------------------------------------- |
| Pass       | Test was executed and the observed result matched the expected result                   |
| Fail       | Test was executed and the observed result did not match the expected result             |
| Blocked    | Test could not be completed because of an environment, dependency or prerequisite issue |
| Not tested | Test has not yet been executed                                                          |

## 4. Execution Environment

Complete this section when testing begins.

| Item                               | Value                                                     |
| ---------------------------------- | --------------------------------------------------------- |
| Application version / commit       | To be recorded                                            |
| Test date                          | To be recorded                                            |
| Tester                             | To be recorded                                            |
| Environment                        | Local / CI / staging                                      |
| Backend runtime                    | To be recorded                                            |
| Database version                   | To be recorded                                            |
| Browser and version (manual tests) | To be recorded                                            |
| Test database                      | Dedicated test database — record name without credentials |
| External services                  | Test mode or mocks — record which were used               |

Never record passwords, API secrets, production credentials or real customer personal information in this document.

## 5. Test Execution Records

Use the corresponding test IDs from `TEST-PLAN.md`. Record the actual result and evidence only after execution.

Each test ID should have its own execution record. The initial grouped entries below are placeholders, not individual test executions.

### 5.1 Guest User

| Test ID                | Actual result | Status     | Execution date | Evidence / issue link | Notes                                              |
| ---------------------- | ------------- | ---------- | -------------- | --------------------- | -------------------------------------------------- |
| GUEST-001 to GUEST-025 | Not tested    | Not tested | —              | —                     | Create one execution row per test ID when executed |

### 5.2 Registered User

| Test ID              | Actual result | Status     | Execution date | Evidence / issue link | Notes                                              |
| -------------------- | ------------- | ---------- | -------------- | --------------------- | -------------------------------------------------- |
| USER-001 to USER-025 | Not tested    | Not tested | —              | —                     | Create one execution row per test ID when executed |

### 5.3 Cashier

| Test ID              | Actual result | Status     | Execution date | Evidence / issue link | Notes                                              |
| -------------------- | ------------- | ---------- | -------------- | --------------------- | -------------------------------------------------- |
| CASH-001 to CASH-014 | Not tested    | Not tested | —              | —                     | Create one execution row per test ID when executed |

### 5.4 Admin

| Test ID                | Actual result | Status     | Execution date | Evidence / issue link | Notes                                              |
| ---------------------- | ------------- | ---------- | -------------- | --------------------- | -------------------------------------------------- |
| ADMIN-001 to ADMIN-023 | Not tested    | Not tested | —              | —                     | Create one execution row per test ID when executed |

### 5.5 Private Screening Customer

| Test ID                    | Actual result | Status     | Execution date | Evidence / issue link | Notes                                              |
| -------------------------- | ------------- | ---------- | -------------- | --------------------- | -------------------------------------------------- |
| PRIVATE-001 to PRIVATE-030 | Not tested    | Not tested | —              | —                     | Create one execution row per test ID when executed |

### 5.6 Cross-role and System Tests

| Test ID            | Actual result | Status     | Execution date | Evidence / issue link | Notes                                              |
| ------------------ | ------------- | ---------- | -------------- | --------------------- | -------------------------------------------------- |
| SYS-001 to SYS-010 | Not tested    | Not tested | —              | —                     | Create one execution row per test ID when executed |

**Traceability:** When recording results, create one row for every individual test ID. For example, `GUEST-001`, `GUEST-002` and `GUEST-003` should have separate execution records. This makes it possible to track exactly which tests passed, failed or remain untested.

## 6. Automated Test Execution

Record the actual Jest and Supertest results here.

| Run date       | Branch / commit | Command or workflow         | Tests passed | Tests failed | Skipped | Result link                |
| -------------- | --------------- | --------------------------- | -----------: | -----------: | ------: | -------------------------- |
| To be recorded | To be recorded  | `npm test` / GitHub Actions |            — |            — |       — | Add GitHub Actions run URL |

### Coverage Results

| Coverage metric | Result       |
| --------------- | ------------ |
| Statements      | Not measured |
| Branches        | Not measured |
| Functions       | Not measured |
| Lines           | Not measured |

Generate a coverage report using the configured Jest command, for example `npx jest --coverage`, if supported by the project configuration. Record the actual output; do not estimate coverage.

## 7. Manual Testing Evidence

For manual tests, attach or link evidence such as:

- Screenshots of the relevant page or workflow.
- A short screen recording for multi-step user journeys, if appropriate.
- Browser and viewport information for responsive checks.
- Relevant GitHub issue for a discovered defect.

Use neutral filenames such as:

- `GUEST-016-seat-selection.png`
- `ADMIN-014-create-showtime.png`

Avoid including customer personal data in screenshots.

## 8. Defect and Issue Log

Record defects discovered during testing.

| Issue ID       | Related test ID | Description                | Priority     | Status                        | Fix / pull request   |
| -------------- | --------------- | -------------------------- | ------------ | ----------------------------- | -------------------- |
| To be recorded | To be recorded  | Record the observed defect | P0 / P1 / P2 | Open / In progress / Resolved | Add issue or PR link |

## 9. Known Limitations to Track

The following points were identified during requirements review. They should not be reported as passed until implementation and test evidence confirm them.

- **First-showtime surcharge:** The required 15% increase needs verification against the actual pricing implementation and configuration.
- **Unpaid reservation release:** The required release two hours before showtime must be distinguished from short temporary seat holds.
- **Dynamic pricing:** Occupancy-based pricing and seat-specific pricing rules need implementation-level verification.
- **Wheelchair positions:** The required ten dedicated positions need verification against the actual seating layout.
- **Quick Best Seat:** The automatic seat-selection feature needs implementation-level verification.
- **Stripe webhook idempotency:** Full event-level idempotency is a known limitation. Existing safeguards should not be described as complete event-level idempotency.
- **Auditorium configuration:** Auditorium names, capacities and seating exclusions need to be compared with the required specification.

## 10. Final Testing Summary

Complete this section after test execution.

| Area                  | Summary                                        |
| --------------------- | ---------------------------------------------- |
| Overall test coverage | To be completed using actual test results      |
| Critical failures     | To be completed                                |
| Outstanding defects   | To be completed                                |
| Blocked tests         | To be completed                                |
| CI/CD result          | To be completed with a GitHub Actions run link |
| Remaining risks       | To be completed                                |
| Final assessment      | To be completed after reviewing the evidence   |

**Acceptance principle:** The test plan describes what should be verified. This results document records what was actually verified. A test is not considered successful without execution evidence.
