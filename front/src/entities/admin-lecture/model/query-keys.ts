export const adminLectureKeys = {
  all: ['admin-lectures'] as const,
  list: (topicId: string) => [...adminLectureKeys.all, 'list', topicId] as const,
  detail: (id: string) => [...adminLectureKeys.all, 'detail', id] as const,
};
