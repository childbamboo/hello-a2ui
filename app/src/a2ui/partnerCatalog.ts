import { MessageProcessor } from '@a2ui/web_core';
import type { ActionListener } from '@a2ui/web_core';
import { basicCatalog } from '@a2ui/web_core/catalogs/basic/v1';

/**
 * The catalog the host grants to *external* (partner) agents.
 *
 * It is a strict subset of the A2UI v1.0 basic catalog: partner agents may
 * show information, offer choices and checkboxes, but may not render free-text inputs,
 * media, or open URLs. Anything outside this list is rejected by the A2UI
 * validator before it ever reaches the screen.
 */
export const PARTNER_CATALOG_ID = 'https://portal.example/a2ui/catalogs/partner/v1';

export const ALLOWED_COMPONENTS = [
  'Text',
  'Icon',
  'Row',
  'Column',
  'List',
  'Card',
  'Divider',
  'Button',
  'ChoicePicker',
  'CheckBox',
] as const;

export const DENIED_EXAMPLES = ['TextField', 'DateTimeInput', 'Image', 'Video', 'openUrl'];

export const partnerCatalog = basicCatalog.copyWith({
  catalogId: PARTNER_CATALOG_ID,
  components: [...basicCatalog.components.values()].filter((c) =>
    (ALLOWED_COMPONENTS as readonly string[]).includes(c.name),
  ),
  functions: [...basicCatalog.functions.values()].filter((f) => f.name !== 'openUrl'),
});

export function createPartnerProcessor(onAction: ActionListener) {
  return new MessageProcessor([partnerCatalog], onAction, {
    validationConfig: {
      // Reject any component or function the catalog does not define.
      allowUnknownElements: false,
      // Allow progressive (streamed) trees.
      allowDanglingReferences: true,
      allowOrphanComponents: true,
      allowMissingRoot: true,
    },
  });
}
