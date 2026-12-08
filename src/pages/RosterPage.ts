import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Teacher "Class roster" section (the teacher's default section).
 *
 * Verified from the live bundle AND the dashboard source (run #5 fix):
 * - Search input placeholder "Search ID or name…", 300 ms debounce,
 *   matches student_id or full_name.
 * - The teacher roster PAGINATES, 25 per page: footer
 *   "Page X of Y · N students" with Previous/Next buttons. There is NO
 *   "Showing X of Y" text and NO "Show more" button on the teacher
 *   roster — those live only in the admin view (AdminView.jsx), which
 *   is why run #5 failed all 9 roster tests at expectLoaded.
 * - Each row has "Predict", "Edit" and delete buttons.
 * - "Predict" opens the prediction panel: while scoring shows
 *   "Scoring <id>…"; the result shows "Model verdict" + a probability
 *   like "42.3%". If the student lacks age/gender, a form appears
 *   ("Enter the missing details for this prediction…") with inputs
 *   #prediction-age (number, 1–120, required) and #prediction-gender
 *   (text, required) and a "Run prediction" submit button.
 */
export class RosterPage {
  readonly page: Page;
  readonly searchInput: Locator;
  readonly pageFooterText: Locator;
  readonly nextPageButton: Locator;
  readonly previousPageButton: Locator;
  readonly studentsTitle: Locator;
  readonly predictButtons: Locator;
  readonly predictionAgeInput: Locator;
  readonly predictionGenderInput: Locator;
  readonly runPredictionButton: Locator;
  readonly modelVerdict: Locator;
  readonly predictionProbability: Locator;

  constructor(page: Page) {
    this.page = page;
    this.searchInput = page.getByPlaceholder('Search ID or name…');
    // Teacher footer: "Page X of Y · N students" (pagination, 25/page).
    this.pageFooterText = page.getByText(/Page \d+ of \d+ · \d+ students/);
    this.nextPageButton = page.getByRole('button', { name: 'Next', exact: true });
    this.previousPageButton = page.getByRole('button', { name: 'Previous', exact: true });
    // "Students" appears twice as plain text (the "Students" stat-card
    // label and the table card title) — target the table card's <h2>.
    this.studentsTitle = page.getByRole('heading', { name: 'Students', exact: true });
    this.predictButtons = page.getByRole('button', { name: 'Predict', exact: true });
    this.predictionAgeInput = page.locator('#prediction-age');
    this.predictionGenderInput = page.locator('#prediction-gender');
    this.runPredictionButton = page.getByRole('button', { name: 'Run prediction', exact: true });
    this.modelVerdict = page.getByText('Model verdict', { exact: true });
    // The prediction probability is a badge in the prediction panel.
    // A bare page-wide /\d+\.\d%/ is wrong: the "Avg attendance" stat
    // card also renders a decimal % ("87.5%"), so it would match twice.
    this.predictionProbability = page
      .locator('span[data-slot="badge"]')
      .filter({ hasText: /\d+\.\d%/ });
  }

  async expectLoaded(): Promise<void> {
    await expect(this.studentsTitle).toBeVisible();
    await expect(this.searchInput).toBeVisible();
    await expect(this.pageFooterText).toBeVisible();
  }

  async readPage(): Promise<{ page: number; pageCount: number; total: number }> {
    const text = (await this.pageFooterText.innerText()).trim();
    const match = /Page (\d+) of (\d+) · (\d+) students/.exec(text);
    if (!match) throw new Error(`Could not parse roster page from "${text}".`);
    return { page: Number(match[1]), pageCount: Number(match[2]), total: Number(match[3]) };
  }

  async search(query: string): Promise<void> {
    await this.searchInput.fill(query);
  }

  async clearSearch(): Promise<void> {
    await this.searchInput.fill('');
  }

  /**
   * Click "Predict" on a row and report what the panel shows.
   * 'form' = the student lacks age/gender (missing-details form);
   * 'result' = a prediction result appeared straight away.
   */
  async openPredictorForRow(index: number): Promise<'form' | 'result'> {
    await this.predictButtons.nth(index).click();
    // Race the two possible panel states. Each branch resolves to null
    // on timeout (never rejects) so the losing branch cannot surface an
    // unhandled rejection after the race settles.
    const formAppears = this.predictionAgeInput
      .waitFor({ state: 'visible', timeout: 15_000 })
      .then(() => 'form' as const, () => null);
    const resultAppears = this.modelVerdict
      .waitFor({ state: 'visible', timeout: 15_000 })
      .then(() => 'result' as const, () => null);
    const winner = await Promise.race([formAppears, resultAppears]);
    if (!winner) {
      throw new Error(
        `Prediction panel for row ${index} showed neither the missing-details form nor a result within 15 s.`,
      );
    }
    return winner;
  }

  /**
   * Scan rows for one whose student lacks age/gender (the panel then
   * shows the missing-details form). Returns the row index, or -1 if
   * none of the first maxRows rows needs details.
   */
  async findStudentWithMissingDetails(maxRows = 8): Promise<number> {
    const count = Math.min(await this.predictButtons.count(), maxRows);
    for (let i = 0; i < count; i += 1) {
      const kind = await this.openPredictorForRow(i);
      if (kind === 'form') return i;
    }
    return -1;
  }

  async fillMissingDetailsAndPredict(age: string, gender: string): Promise<void> {
    await this.predictionAgeInput.fill(age);
    await this.predictionGenderInput.fill(gender);
    await this.runPredictionButton.click();
  }

  async expectPredictionResult(): Promise<void> {
    await expect(this.modelVerdict).toBeVisible();
    await expect(this.predictionProbability).toBeVisible();
  }

  async expectNoPredictionResult(): Promise<void> {
    await expect(this.modelVerdict).toHaveCount(0);
  }
}
