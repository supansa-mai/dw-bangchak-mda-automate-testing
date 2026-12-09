import { uniqueName } from '@helpers/test-data';
import type { SectionTemplateForm } from '@pages/report-section.page';

/** A section template with every required field; `name` defaults to a unique AUTO name */
export function sectionTemplate(
  companies: string[],
  name = uniqueName('Section'),
): Required<SectionTemplateForm> {
  return {
    name,
    companies,
    systemPrompt: 'Act as a financial analyst. Use only the linked data.',
    writingGuidance: 'Start with a 2-line summary, then bullet points.',
  };
}

/** Step 1 of a report template; `name` defaults to a unique AUTO name */
export function reportTemplate(companies: string[], sections: string[], name = uniqueName('Report')) {
  return { name, companies, sections };
}
