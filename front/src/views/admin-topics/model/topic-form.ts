import {
  ADMIN_TOPIC_DESCRIPTION_MAX,
  ADMIN_TOPIC_ICON_MAX,
  ADMIN_TOPIC_ICON_RE,
  ADMIN_TOPIC_ID_RE,
  ADMIN_TOPIC_NAME_MAX,
  ADMIN_TOPIC_SORT_MAX,
  type AdminTopic,
  type AdminTopicInput,
} from '@/entities/admin-topic';
import {
  emptyLocaleDraft,
  exceedsLocaleDraft,
  toI18nInput,
  toLocaleDraft,
  type LocaleDraft,
} from '@/shared/lib';

export type TopicDraft = {
  id: string;
  sort: string;
  icon: string;
  name: LocaleDraft;
  description: LocaleDraft;
};

export type TopicFormErrorKey = 'id' | 'sort' | 'icon' | 'name' | 'description';
export type TopicFormErrors = Partial<Record<TopicFormErrorKey, true>>;

export function emptyTopicDraft(nextSort: number): TopicDraft {
  return {
    id: '',
    sort: String(nextSort),
    icon: '',
    name: emptyLocaleDraft(),
    description: emptyLocaleDraft(),
  };
}

export function topicToDraft(topic: AdminTopic): TopicDraft {
  return {
    id: topic.id,
    sort: String(topic.sort),
    icon: topic.icon,
    name: toLocaleDraft(topic.name),
    description: toLocaleDraft(topic.description),
  };
}

export type TopicFormResult =
  { ok: true; value: AdminTopicInput & { id: string } } | { ok: false; errors: TopicFormErrors };

export function buildTopicInput(draft: TopicDraft, requireId: boolean): TopicFormResult {
  const errors: TopicFormErrors = {};
  const id = draft.id.trim();
  const icon = draft.icon.trim();
  const sort = Number(draft.sort);

  if (requireId && !ADMIN_TOPIC_ID_RE.test(id)) errors.id = true;
  if (
    draft.sort.trim() === '' ||
    !Number.isInteger(sort) ||
    sort < 1 ||
    sort > ADMIN_TOPIC_SORT_MAX
  ) {
    errors.sort = true;
  }
  if (icon.length > ADMIN_TOPIC_ICON_MAX || !ADMIN_TOPIC_ICON_RE.test(icon)) errors.icon = true;
  if (draft.name.uz.trim() === '' || exceedsLocaleDraft(draft.name, ADMIN_TOPIC_NAME_MAX)) {
    errors.name = true;
  }
  if (
    draft.description.uz.trim() === '' ||
    exceedsLocaleDraft(draft.description, ADMIN_TOPIC_DESCRIPTION_MAX)
  ) {
    errors.description = true;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      id,
      sort,
      icon,
      name: toI18nInput(draft.name),
      description: toI18nInput(draft.description),
    },
  };
}
