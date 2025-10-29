-- Remove existing admin user and related data
DELETE FROM auth.users WHERE email = 'admin@greenhour.org';

-- Create new admin user
INSERT INTO auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  email_change,
  email_change_token_new,
  recovery_token
) VALUES (
  '00000000-0000-0000-0000-000000000000',
  gen_random_uuid(),
  'authenticated',
  'authenticated',
  'admin@greenhour.org',
  crypt('admin123', gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}',
  '{"full_name":"Admin User"}',
  now(),
  now(),
  '',
  '',
  '',
  ''
);

-- Insert profile (using the newly created user id)
INSERT INTO public.profiles (id, email, full_name)
SELECT id, email, 'Admin User'
FROM auth.users
WHERE email = 'admin@greenhour.org'
ON CONFLICT (id) DO NOTHING;

-- Insert admin role
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::app_role
FROM auth.users
WHERE email = 'admin@greenhour.org'
ON CONFLICT (user_id, role) DO NOTHING;