import {
  BookOpen,
  Briefcase,
  FileText,
  Gavel,
  Globe,
  Landmark,
  Leaf,
  Scale,
  ScrollText,
  Search,
  Shield,
  ShoppingBag,
  Siren,
  Users,
  type LucideIcon,
} from 'lucide-react';

const TOPIC_ICON_MAP: Readonly<Record<string, LucideIcon>> = {
  book: BookOpen,
  'book-open': BookOpen,
  briefcase: Briefcase,
  'file-text': FileText,
  gavel: Gavel,
  globe: Globe,
  landmark: Landmark,
  leaf: Leaf,
  scale: Scale,
  'scroll-text': ScrollText,
  search: Search,
  shield: Shield,
  'shopping-bag': ShoppingBag,
  siren: Siren,
  users: Users,
};

export function getTopicIcon(iconKey: string): LucideIcon {
  return TOPIC_ICON_MAP[iconKey] ?? Scale;
}
