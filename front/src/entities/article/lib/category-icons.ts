import {
  Award,
  BookOpen,
  Briefcase,
  FileText,
  Gavel,
  Globe,
  Landmark,
  Leaf,
  Scale,
  Shield,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  ARTICLE_CATEGORIES,
  type ArticleCategoryIconKey,
  type ArticleCategoryKey,
} from '@/shared/config';

const CATEGORY_ICON_MAP: Readonly<Record<ArticleCategoryIconKey, LucideIcon>> = {
  award: Award,
  landmark: Landmark,
  scale: Scale,
  'file-text': FileText,
  users: Users,
  briefcase: Briefcase,
  shield: Shield,
  gavel: Gavel,
  leaf: Leaf,
  globe: Globe,
  'book-open': BookOpen,
};

export function isArticleCategoryKey(category: string): category is ArticleCategoryKey {
  return Object.hasOwn(ARTICLE_CATEGORIES, category);
}

export function getArticleCategoryIcon(category: string): LucideIcon {
  if (!isArticleCategoryKey(category)) {
    return FileText;
  }
  const iconKey = ARTICLE_CATEGORIES[category].icon;
  return CATEGORY_ICON_MAP[iconKey];
}
