export type Tenant = {
  id: string;
  slug: string;
  name: string;
  portal: string;
  branding: { logoUrl?: string; coverUrl?: string; displayName: string; primaryColor: string; timezone: string };
};
