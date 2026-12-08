import { expect, type Locator, type Page } from '@playwright/test';

/**
 * "Pathway predictors" section — the CGPA trend predictor card.
 *
 * Verified from the live bundle AND the dashboard source (run #5 fix):
 * heading "Pathway predictors"; the predictors page defaults to the
 * "Field & college" tab, so the CGPA panel is NOT mounted until the
 * "CGPA trend" tab is clicked — expectLoaded must click it first
 * (run #5 failed all 4 CGPA tests here: the card locator found
 * nothing while the tab was inactive). The CGPA card is a real <form>
 * (PredictorLayout, native validation, no noValidate). Fields and
 * defaults: attendance_rate 75 (max 100), avg_test_score 70 (max 100),
 * assignments_submitted_pct 75 (max 100), study_hours_per_week 10
 * (max 60), previous_semester_gpa 3 (max 4, step 0.1),
 * lms_login_frequency_per_week 5 (max 50). Input ids are `cgpa-<field>`.
 * Submit button "Predict" (becomes "Predicting…" while loading). The
 * result shows the predicted GPA as "X.XX / 4.00" with a trend badge.
 */
export type CgpaInputs = Partial<{
  attendance_rate: string;
  avg_test_score: string;
  assignments_submitted_pct: string;
  study_hours_per_week: string;
  previous_semester_gpa: string;
  lms_login_frequency_per_week: string;
}>;

export class PredictorsPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly cgpaTab: Locator;
  readonly cgpaCard: Locator;

  constructor(page: Page) {
    this.page = page;
    // "Pathway predictors" appears twice (the section <h1> and a card
    // <h2>) — target the section title.
    this.heading = page.getByRole('heading', {
      name: 'Pathway predictors',
      level: 1,
      exact: true,
    });
    this.cgpaTab = page.getByRole('tab', { name: 'CGPA trend', exact: true });
    this.cgpaCard = page.locator('#cgpa-attendance_rate').locator('xpath=ancestor::form[1]');
  }

  cgpaInput(field: keyof CgpaInputs): Locator {
    return this.page.locator(`#cgpa-${field}`);
  }

  cgpaPredictButton(): Locator {
    return this.cgpaCard.getByRole('button', { name: 'Predict', exact: true });
  }

  async expectLoaded(): Promise<void> {
    await expect(this.heading).toBeVisible();
    // The page defaults to the "Field & college" tab: the CGPA panel
    // is not mounted until its tab is clicked.
    await this.cgpaTab.click();
    await expect(this.cgpaCard).toBeVisible();
  }

  async fillCgpa(values: CgpaInputs): Promise<void> {
    for (const [field, value] of Object.entries(values)) {
      await this.cgpaInput(field as keyof CgpaInputs).fill(value);
    }
  }

  async submitCgpa(): Promise<void> {
    await this.cgpaPredictButton().click();
  }

  /** The predicted GPA shown as "X.XX / 4.00". */
  async expectCgpaResult(): Promise<void> {
    await expect(this.page.getByText(/\/ 4\.00/)).toBeVisible();
  }

  async expectNoCgpaResult(): Promise<void> {
    await expect(this.page.getByText(/\/ 4\.00/)).toHaveCount(0);
  }

  async readPredictedGpa(): Promise<number> {
    const text = await this.page.locator('body').innerText();
    const match = /(\d\.\d{2})\/ 4\.00/.exec(text);
    if (!match) throw new Error('No predicted GPA ("X.XX / 4.00") visible on the page.');
    return Number(match[1]);
  }

  /** Native validation state of a CGPA field (rangeOverflow / message). */
  async cgpaFieldValidity(field: keyof CgpaInputs): Promise<{ valid: boolean; message: string }> {
    return this.cgpaInput(field).evaluate((el) => {
      const input = el as HTMLInputElement;
      return { valid: input.validity.valid, message: input.validationMessage };
    });
  }
}
