export type Tenant = {
  id: string;
  slug: string;
  name: string;
  portal: string;
  branding: { logoUrl?: string; coverUrl?: string; address?: string; phone?: string; loginNotice?: string; displayName: string; primaryColor: string; timezone: string };
};
