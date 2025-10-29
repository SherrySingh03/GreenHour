import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Shield, Users, Trash2, LogOut, Plus, Edit, X, Trophy } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { OrganizationLeaderboard } from "@/components/OrganizationLeaderboard";

interface Volunteer {
  id: string;
  full_name: string;
  email: string;
  organization: string | null;
  organization_id: string | null;
  role: string;
}

interface Organization {
  id: string;
  name: string;
  created_at: string;
  created_by: string | null;
}

interface TrashItem {
  id: string;
  name: string;
  category: string;
  points: number;
  icon_name: string | null;
  image_url: string | null;
  is_active: boolean;
}

const SuperAdmin = () => {
  const navigate = useNavigate();
  const [volunteers, setVolunteers] = useState<Volunteer[]>([]);
  const [trashItems, setTrashItems] = useState<TrashItem[]>([]);
  const [editingVolunteer, setEditingVolunteer] = useState<Volunteer | null>(null);
  const [editingItem, setEditingItem] = useState<TrashItem | null>(null);
  const [showVolunteerDialog, setShowVolunteerDialog] = useState(false);
  const [showItemDialog, setShowItemDialog] = useState(false);
  const [loading, setLoading] = useState(false);

  // Form states
  const [volunteerOrgId, setVolunteerOrgId] = useState("");
  const [volunteerRole, setVolunteerRole] = useState<"volunteer" | "admin">("volunteer");
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [isAddingNewOrg, setIsAddingNewOrg] = useState(false);
  const [itemName, setItemName] = useState("");
  const [itemCategory, setItemCategory] = useState("");
  const [itemPoints, setItemPoints] = useState("");
  const [itemIcon, setItemIcon] = useState("");
  const [itemImage, setItemImage] = useState<File | null>(null);
  const [itemImagePreview, setItemImagePreview] = useState<string | null>(null);
  
  // Organization management states
  const [showCreateOrgDialog, setShowCreateOrgDialog] = useState(false);
  const [showRenameOrgDialog, setShowRenameOrgDialog] = useState(false);
  const [showDeleteOrgDialog, setShowDeleteOrgDialog] = useState(false);
  const [newOrgName, setNewOrgName] = useState("");
  const [selectedOrg, setSelectedOrg] = useState("");
  const [renameOrgNewName, setRenameOrgNewName] = useState("");
  
  // Organization leaderboard state
  interface OrgLeaderboardEntry {
    organizationId: string;
    organizationName: string;
    totalPoints: number;
    volunteerCount: number;
    rank: number;
  }
  const [orgLeaderboard, setOrgLeaderboard] = useState<OrgLeaderboardEntry[]>([]);

  useEffect(() => {
    checkAuth();

    // Set up real-time listener for role changes
    const setupRoleListener = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const channel = supabase
        .channel('super-admin-role-changes')
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'user_roles',
            filter: `user_id=eq.${user.id}`
          },
          (payload) => {
            const newRole = payload.new.role;
            console.log('Role changed to:', newRole);
            
            if (newRole === 'volunteer') {
              toast.info("Your role has been changed to Volunteer. Redirecting...");
              setTimeout(() => navigate("/dashboard"), 2000);
            } else if (newRole === 'admin') {
              toast.info("Your role has been changed to Admin. Redirecting...");
              setTimeout(() => navigate("/admin"), 2000);
            }
          }
        )
        .subscribe();

      return channel;
    };

    // Set up real-time listener for trash items changes
    const setupTrashItemsListener = async () => {
      const channel = supabase
        .channel('trash-items-changes')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'trash_items'
          },
          () => {
            console.log('Trash items changed, reloading...');
            loadTrashItems();
          }
        )
        .subscribe();

      return channel;
    };

    // Set up real-time listener for profiles changes (organization updates)
    const setupProfilesListener = async () => {
      const channel = supabase
        .channel('profiles-changes')
        .on(
          'postgres_changes',
          {
            event: '*', // Listen to all events (INSERT, UPDATE, DELETE)
            schema: 'public',
            table: 'profiles'
          },
          (payload) => {
            console.log('Profile changed:', payload);
            loadVolunteers();
          }
        )
        .subscribe();

      return channel;
    };

    // Set up real-time listener for organizations changes
    const setupOrganizationsListener = async () => {
      const channel = supabase
        .channel('organizations-changes')
        .on(
          'postgres_changes',
          {
            event: '*', // Listen to all events (INSERT, UPDATE, DELETE)
            schema: 'public',
            table: 'organizations'
          },
          (payload) => {
            console.log('Organization changed (realtime):', payload);
            loadOrganizations();
            loadVolunteers(); // Reload volunteers to get updated org names
          }
        )
        .subscribe((status) => {
          console.log('Organizations realtime subscription status:', status);
        });

      return channel;
    };

    // Set up real-time listener for collection logs changes
    const setupCollectionLogsListener = async () => {
      const channel = supabase
        .channel('collection-logs-changes')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'collection_logs'
          },
          () => {
            console.log('Collection logs changed, reloading leaderboard...');
            loadOrgLeaderboard();
          }
        )
        .subscribe();

      return channel;
    };

    const roleChannelPromise = setupRoleListener();
    const trashChannelPromise = setupTrashItemsListener();
    const profilesChannelPromise = setupProfilesListener();
    const organizationsChannelPromise = setupOrganizationsListener();
    const collectionLogsChannelPromise = setupCollectionLogsListener();

    return () => {
      roleChannelPromise.then(channel => {
        if (channel) supabase.removeChannel(channel);
      });
      trashChannelPromise.then(channel => {
        if (channel) supabase.removeChannel(channel);
      });
      profilesChannelPromise.then(channel => {
        if (channel) supabase.removeChannel(channel);
      });
      organizationsChannelPromise.then(channel => {
        if (channel) supabase.removeChannel(channel);
      });
      collectionLogsChannelPromise.then(channel => {
        if (channel) supabase.removeChannel(channel);
      });
    };
  }, []);

  const checkAuth = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      navigate("/login");
      return;
    }

    // Check if user is super admin
    const { data: roleData } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleData?.role !== "super_admin") {
      toast.error("Access denied. Super admin privileges required.");
      navigate("/dashboard");
      return;
    }

    loadVolunteers();
    loadTrashItems();
    loadOrganizations();
    loadOrgLeaderboard();
  };

  const loadVolunteers = async () => {
    // Get all profiles with organization info
    const { data: profilesData, error: profilesError } = await supabase
      .from("profiles")
      .select(`
        id,
        full_name,
        email,
        organization,
        organization_id
      `)
      .order("full_name");

    if (profilesError) {
      console.error("Error loading profiles:", profilesError);
      toast.error("Failed to load users");
      return;
    }

    // Get roles for all users
    const { data: rolesData } = await supabase
      .from("user_roles")
      .select("user_id, role");

    // Get organization names
    const { data: orgsData } = await supabase
      .from("organizations")
      .select("id, name");

    // Create maps
    const userRoles = new Map(rolesData?.map(r => [r.user_id, r.role]) || []);
    const orgNames = new Map(orgsData?.map(o => [o.id, o.name]) || []);

    // Filter out super admins and attach roles and org names
    const usersWithRoles = profilesData?.filter(profile => {
      const role = userRoles.get(profile.id);
      return role !== "super_admin";
    }).map(profile => ({
      ...profile,
      role: userRoles.get(profile.id) || "volunteer",
      organization: profile.organization_id ? orgNames.get(profile.organization_id) : null
    })) || [];

    setVolunteers(usersWithRoles);
  };

  const loadTrashItems = async () => {
    const { data, error } = await supabase
      .from("trash_items")
      .select("*")
      .order("category");

    if (error) {
      console.error("Error loading trash items:", error);
      toast.error("Failed to load trash items");
      return;
    }

    setTrashItems(data || []);
  };

  const loadOrganizations = async () => {
    console.log("Loading organizations...");
    const { data, error } = await supabase
      .from("organizations")
      .select("*")
      .order("name");

    if (error) {
      console.error("Error loading organizations:", error);
      toast.error("Failed to load organizations");
      return;
    }

    console.log("Loaded organizations:", data);
    setOrganizations(data || []);
  };

  const handleUpdateVolunteerOrg = async () => {
    if (!editingVolunteer) return;

    setLoading(true);
    
    // Update organization (convert "none" to null)
    const orgId = volunteerOrgId === "none" || !volunteerOrgId ? null : volunteerOrgId;
    const { error: orgError } = await supabase
      .from("profiles")
      .update({ organization_id: orgId })
      .eq("id", editingVolunteer.id);

    if (orgError) {
      console.error("Error updating organization:", orgError);
      toast.error("Failed to update volunteer organization");
      setLoading(false);
      return;
    }

    // Update role if changed
    if (volunteerRole !== editingVolunteer.role) {
      // Try to update existing role
      const { data, error: roleError } = await supabase
        .from("user_roles")
        .update({ role: volunteerRole })
        .eq("user_id", editingVolunteer.id)
        .select();

      // If no rows were updated, insert a new role
      if (!roleError && (!data || data.length === 0)) {
        const { error: insertError } = await supabase
          .from("user_roles")
          .insert({ user_id: editingVolunteer.id, role: volunteerRole });
        
        if (insertError) {
          console.error("Error inserting role:", insertError);
          toast.error("Failed to update volunteer role");
          setLoading(false);
          return;
        }
      } else if (roleError) {
        console.error("Error updating role:", roleError);
        toast.error("Failed to update volunteer role");
        setLoading(false);
        return;
      }
    }

    setLoading(false);
    toast.success("Volunteer updated successfully");
    setShowVolunteerDialog(false);
    setEditingVolunteer(null);
    setVolunteerOrgId("none");
    setVolunteerRole("volunteer");
    setIsAddingNewOrg(false);
    loadVolunteers();
  };

  const handleToggleRole = async (volunteer: Volunteer) => {
    const newRole = volunteer.role === "admin" ? "volunteer" : "admin";
    
    if (!confirm(`Change ${volunteer.full_name}'s role from ${volunteer.role} to ${newRole}?`)) {
      return;
    }

    setLoading(true);
    
    // Try to update existing role
    const { data, error } = await supabase
      .from("user_roles")
      .update({ role: newRole })
      .eq("user_id", volunteer.id)
      .select();

    // If no rows were updated, insert a new role
    if (!error && (!data || data.length === 0)) {
      const { error: insertError } = await supabase
        .from("user_roles")
        .insert({ user_id: volunteer.id, role: newRole });
      
      if (insertError) {
        console.error("Error inserting role:", insertError);
        toast.error("Failed to update user role");
        setLoading(false);
        return;
      }
    } else if (error) {
      console.error("Error updating role:", error);
      toast.error("Failed to update user role");
      setLoading(false);
      return;
    }

    setLoading(false);
    toast.success(`User role changed to ${newRole} successfully`);
    loadVolunteers();
  };

  const handleSaveTrashItem = async () => {
    if (!itemName || !itemCategory || !itemPoints) {
      toast.error("Please fill in all required fields");
      return;
    }

    setLoading(true);

    let imageUrl = editingItem?.image_url || null;

    // Upload image if a new one is selected
    if (itemImage) {
      try {
        // Use compression utility for image uploads
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          toast.error("Not authenticated");
          setLoading(false);
          return;
        }

        // Import compression utility dynamically
        const { uploadCompressedImage } = await import('@/lib/imageCompression');
        imageUrl = await uploadCompressedImage(itemImage, user.id, supabase);
      } catch (uploadError: any) {
        console.error("Error uploading image:", uploadError);
        toast.error(uploadError.message || "Failed to upload image");
        setLoading(false);
        return;
      }
    }

    if (editingItem) {
      // Update existing item
      const { error } = await supabase
        .from("trash_items")
        .update({
          name: itemName,
          category: itemCategory,
          points: parseInt(itemPoints),
          icon_name: itemIcon || null,
          image_url: imageUrl,
        })
        .eq("id", editingItem.id);

      if (error) {
        console.error("Error updating item:", error);
        toast.error("Failed to update item");
        setLoading(false);
        return;
      }

      toast.success("Item updated successfully");
    } else {
      // Create new item
      const { error } = await supabase
        .from("trash_items")
        .insert({
          name: itemName,
          category: itemCategory,
          points: parseInt(itemPoints),
          icon_name: itemIcon || null,
          image_url: imageUrl,
          is_active: true,
        });

      if (error) {
        console.error("Error creating item:", error);
        toast.error("Failed to create item");
        setLoading(false);
        return;
      }

      toast.success("Item created successfully");
    }

    setLoading(false);
    setShowItemDialog(false);
    resetItemForm();
    loadTrashItems();
  };

  const handleToggleItemStatus = async (item: TrashItem) => {
    const { error } = await supabase
      .from("trash_items")
      .update({ is_active: !item.is_active })
      .eq("id", item.id);

    if (error) {
      console.error("Error toggling item status:", error);
      toast.error("Failed to update item status");
      return;
    }

    toast.success(`Item ${!item.is_active ? "activated" : "deactivated"}`);
    loadTrashItems();
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!confirm("Are you sure you want to delete this item?")) return;

    const { error } = await supabase
      .from("trash_items")
      .delete()
      .eq("id", itemId);

    if (error) {
      console.error("Error deleting item:", error);
      toast.error("Failed to delete item");
      return;
    }

    toast.success("Item deleted successfully");
    loadTrashItems();
  };

  const openVolunteerDialog = (volunteer: Volunteer) => {
    setEditingVolunteer(volunteer);
    setVolunteerOrgId(volunteer.organization_id || "none");
    setVolunteerRole(volunteer.role as "volunteer" | "admin");
    setIsAddingNewOrg(false);
    setShowVolunteerDialog(true);
  };

  const openItemDialog = (item?: TrashItem) => {
    if (item) {
      setEditingItem(item);
      setItemName(item.name);
      setItemCategory(item.category);
      setItemPoints(item.points.toString());
      setItemIcon(item.icon_name || "");
      setItemImagePreview(item.image_url);
    }
    setShowItemDialog(true);
  };

  const resetItemForm = () => {
    setEditingItem(null);
    setItemName("");
    setItemCategory("");
    setItemPoints("");
    setItemIcon("");
    setItemImage(null);
    setItemImagePreview(null);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setItemImage(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setItemImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCreateOrganization = async () => {
    if (!newOrgName.trim()) {
      toast.error("Please enter an organization name");
      return;
    }

    if (organizations.some(org => org.name.toLowerCase() === newOrgName.trim().toLowerCase())) {
      toast.error("Organization already exists");
      return;
    }

    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    
    const { error } = await supabase
      .from("organizations")
      .insert({
        name: newOrgName.trim(),
        created_by: user?.id
      });

    if (error) {
      console.error("Error creating organization:", error);
      toast.error("Failed to create organization");
      setLoading(false);
      return;
    }

    setLoading(false);
    console.log("Organization created successfully, reloading...");
    toast.success(`Organization "${newOrgName.trim()}" created successfully`);
    setShowCreateOrgDialog(false);
    setNewOrgName("");
    await loadOrganizations();
    console.log("Current organizations state:", organizations);
  };

  const handleRenameOrganization = async () => {
    if (!selectedOrg || !renameOrgNewName.trim()) {
      toast.error("Please select an organization and enter a new name");
      return;
    }

    if (organizations.some(org => org.id !== selectedOrg && org.name.toLowerCase() === renameOrgNewName.trim().toLowerCase())) {
      toast.error("An organization with this name already exists");
      return;
    }

    setLoading(true);

    const oldOrgName = organizations.find(org => org.id === selectedOrg)?.name;

    // Update organization name
    const { error } = await supabase
      .from("organizations")
      .update({ name: renameOrgNewName.trim() })
      .eq("id", selectedOrg);

    if (error) {
      console.error("Error renaming organization:", error);
      toast.error("Failed to rename organization");
      setLoading(false);
      return;
    }

    setLoading(false);
    toast.success(`Organization renamed from "${oldOrgName}" to "${renameOrgNewName.trim()}"`);
    setShowRenameOrgDialog(false);
    setSelectedOrg("");
    setRenameOrgNewName("");
    loadOrganizations();
    loadVolunteers();
  };

  const handleDeleteOrganization = async () => {
    if (!selectedOrg) {
      toast.error("Please select an organization");
      return;
    }

    const orgName = organizations.find(org => org.id === selectedOrg)?.name;

    if (!confirm(`Are you sure you want to delete "${orgName}"? All users in this organization will be set to "No Organization".`)) {
      return;
    }

    setLoading(true);

    // First, remove organization reference from all profiles
    const { error: profilesError } = await supabase
      .from("profiles")
      .update({ organization_id: null })
      .eq("organization_id", selectedOrg);

    if (profilesError) {
      console.error("Error updating profiles:", profilesError);
      toast.error("Failed to update user profiles");
      setLoading(false);
      return;
    }

    // Then delete the organization
    const { error } = await supabase
      .from("organizations")
      .delete()
      .eq("id", selectedOrg);

    if (error) {
      console.error("Error deleting organization:", error);
      toast.error("Failed to delete organization");
      setLoading(false);
      return;
    }

    setLoading(false);
    toast.success(`Organization "${orgName}" deleted successfully`);
    setShowDeleteOrgDialog(false);
    setSelectedOrg("");
    loadOrganizations();
    loadVolunteers();
  };

  const loadOrgLeaderboard = async () => {
    try {
      // Get all organizations
      const { data: orgsData, error: orgsError } = await supabase
        .from("organizations")
        .select("id, name");

      if (orgsError) {
        console.error("Error loading organizations for leaderboard:", orgsError);
        return;
      }

      if (!orgsData || orgsData.length === 0) {
        setOrgLeaderboard([]);
        return;
      }

      // Get all profiles with their organizations
      const { data: profilesData, error: profilesError } = await supabase
        .from("profiles")
        .select("id, organization_id")
        .not("organization_id", "is", null);

      if (profilesError) {
        console.error("Error loading profiles:", profilesError);
        return;
      }

      // Get all user roles to identify volunteers only
      const userIds = profilesData?.map(p => p.id) || [];
      console.log('[SuperAdmin Leaderboard] Total profiles with org:', userIds.length);
      
      const { data: allRoles } = await supabase
        .from("user_roles")
        .select("user_id, role")
        .in("user_id", userIds);

      console.log('[SuperAdmin Leaderboard] All roles fetched:', allRoles?.length);

      // Build map of volunteers only (exclude admins and super_admins)
      const volunteerIds = new Set<string>();
      const userRolesMap = new Map<string, string[]>();
      
      allRoles?.forEach(roleEntry => {
        if (!userRolesMap.has(roleEntry.user_id)) {
          userRolesMap.set(roleEntry.user_id, []);
        }
        userRolesMap.get(roleEntry.user_id)!.push(roleEntry.role);
      });

      userIds.forEach(userId => {
        const roles = userRolesMap.get(userId) || [];
        const hasAdminRole = roles.some(r => r === 'admin' || r === 'super_admin');
        const hasVolunteerRole = roles.some(r => r === 'volunteer');
        
        if (hasVolunteerRole && !hasAdminRole) {
          volunteerIds.add(userId);
        }
      });

      console.log('[SuperAdmin Leaderboard] Volunteer IDs:', volunteerIds.size);

      // Get approved collection logs for volunteers only
      const volunteerIdsArray = Array.from(volunteerIds);
      
      if (volunteerIdsArray.length === 0) {
        console.log('[SuperAdmin Leaderboard] No volunteers found');
        setOrgLeaderboard([]);
        return;
      }
      
      const { data: logsData, error: logsError } = await supabase
        .from("collection_logs")
        .select("user_id, points")
        .eq("status", "approved")
        .in("user_id", volunteerIdsArray);

      console.log('[SuperAdmin Leaderboard] Approved logs:', logsData?.length);

      if (logsError) {
        console.error("Error loading collection logs:", logsError);
        return;
      }

      // Calculate points per organization
      const orgStats = new Map<string, { totalPoints: number; volunteers: Set<string> }>();

      orgsData.forEach(org => {
        orgStats.set(org.id, { totalPoints: 0, volunteers: new Set() });
      });

      // Count volunteers per org
      profilesData?.forEach(profile => {
        if (profile.organization_id && volunteerIds.has(profile.id)) {
          const stats = orgStats.get(profile.organization_id);
          if (stats) {
            stats.volunteers.add(profile.id);
          }
        }
      });

      // Sum points per org
      logsData?.forEach(log => {
        const profile = profilesData?.find(p => p.id === log.user_id);
        if (profile?.organization_id && volunteerIds.has(log.user_id)) {
          const stats = orgStats.get(profile.organization_id);
          if (stats) {
            stats.totalPoints += log.points || 0;
          }
        }
      });

      // Convert to array and sort
      const leaderboardData: OrgLeaderboardEntry[] = orgsData
        .map(org => {
          const stats = orgStats.get(org.id);
          return {
            organizationId: org.id,
            organizationName: org.name,
            totalPoints: stats?.totalPoints || 0,
            volunteerCount: stats?.volunteers.size || 0,
            rank: 0,
          };
        })
        .filter(entry => entry.volunteerCount > 0) // Only show orgs with volunteers
        .sort((a, b) => b.totalPoints - a.totalPoints)
        .map((entry, index) => ({
          ...entry,
          rank: index + 1,
        }));

      setOrgLeaderboard(leaderboardData);
    } catch (error) {
      console.error("Error loading organization leaderboard:", error);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-muted to-background">
      <header className="border-b bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-primary" />
            <h1 className="text-xl font-bold">Super Admin Dashboard</h1>
          </div>
          <Button variant="ghost" size="sm" onClick={handleLogout}>
            <LogOut className="w-4 h-4 mr-2" />
            Logout
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-7xl">
        <Tabs defaultValue="volunteers" className="space-y-6">
          <TabsList className="grid w-full max-w-2xl grid-cols-4">
            <TabsTrigger value="volunteers">
              <Users className="w-4 h-4 mr-2" />
              Volunteers
            </TabsTrigger>
            <TabsTrigger value="items">
              <Trash2 className="w-4 h-4 mr-2" />
              Trash Items
            </TabsTrigger>
            <TabsTrigger value="organizations">
              <Shield className="w-4 h-4 mr-2" />
              Organizations
            </TabsTrigger>
            <TabsTrigger value="leaderboard">
              <Trophy className="w-4 h-4 mr-2" />
              Leaderboard
            </TabsTrigger>
          </TabsList>

          {/* Volunteers Management */}
          <TabsContent value="volunteers">
            <Card>
              <CardHeader>
                <CardTitle>Volunteer Organization Management</CardTitle>
                <CardDescription>
                  Assign, modify or remove organizations for volunteers
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="max-h-[500px] overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Organization</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {volunteers.map((volunteer) => (
                        <TableRow key={volunteer.id}>
                          <TableCell className="font-medium">{volunteer.full_name}</TableCell>
                          <TableCell>{volunteer.email}</TableCell>
                          <TableCell>
                            <Badge variant={volunteer.role === "admin" ? "default" : "secondary"}>
                              {volunteer.role}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {volunteer.organization ? (
                              <Badge variant="outline">{volunteer.organization}</Badge>
                            ) : (
                              <span className="text-muted-foreground text-sm">No Organization</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openVolunteerDialog(volunteer)}
                                title="Edit Organization"
                              >
                                <Edit className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleToggleRole(volunteer)}
                                disabled={loading}
                                title={`Change to ${volunteer.role === "admin" ? "volunteer" : "admin"}`}
                              >
                                {volunteer.role === "admin" ? "Make Volunteer" : "Make Admin"}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Trash Items Management */}
          <TabsContent value="items">
            <Card>
              <CardHeader>
                <div className="flex justify-between items-center">
                  <div>
                    <CardTitle>Trash Items Configuration</CardTitle>
                    <CardDescription>
                      Manage collectible items and their point values
                    </CardDescription>
                  </div>
                  <Button onClick={() => openItemDialog()}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add Item
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="max-h-[500px] overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Image</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Points</TableHead>
                        <TableHead>Icon</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {trashItems.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          {item.image_url ? (
                            <img 
                              src={item.image_url} 
                              alt={item.name}
                              className="w-12 h-12 object-cover rounded"
                            />
                          ) : (
                            <div className="w-12 h-12 bg-muted rounded flex items-center justify-center text-xs text-muted-foreground">
                              No image
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="font-medium">{item.name}</TableCell>
                        <TableCell>{item.category}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">{item.points} pts</Badge>
                        </TableCell>
                        <TableCell>{item.icon_name || "-"}</TableCell>
                        <TableCell>
                          <Badge variant={item.is_active ? "default" : "outline"}>
                            {item.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openItemDialog(item)}
                            >
                              <Edit className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleToggleItemStatus(item)}
                            >
                              {item.is_active ? "Deactivate" : "Activate"}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteItem(item.id)}
                            >
                              <X className="w-4 h-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Organizations Management */}
          <TabsContent value="organizations">
            <Card>
              <CardHeader>
                <div className="flex justify-between items-center">
                  <div>
                    <CardTitle>Organization Management</CardTitle>
                    <CardDescription>
                      Create, rename, or remove organizations
                    </CardDescription>
                  </div>
                  <Button onClick={() => setShowCreateOrgDialog(true)}>
                    <Plus className="w-4 h-4 mr-2" />
                    Create Organization
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="max-h-[500px] overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Organization Name</TableHead>
                        <TableHead>Users</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {organizations.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={3} className="text-center text-muted-foreground py-8">
                            No organizations yet. Create one or assign users to organizations from the Volunteers tab.
                          </TableCell>
                        </TableRow>
                      ) : (
                        organizations.map((org) => {
                          const userCount = volunteers.filter(v => v.organization_id === org.id).length;
                          return (
                            <TableRow key={org.id}>
                              <TableCell className="font-medium">{org.name}</TableCell>
                              <TableCell>
                                <Badge variant="secondary">{userCount} {userCount === 1 ? 'user' : 'users'}</Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex justify-end gap-2">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setSelectedOrg(org.id);
                                      setRenameOrgNewName(org.name);
                                      setShowRenameOrgDialog(true);
                                    }}
                                    title="Rename Organization"
                                  >
                                    <Edit className="w-4 h-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setSelectedOrg(org.id);
                                      setShowDeleteOrgDialog(true);
                                    }}
                                    title="Delete Organization"
                                  >
                                    <X className="w-4 h-4 text-destructive" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Organization Leaderboard */}
          <TabsContent value="leaderboard">
            <OrganizationLeaderboard entries={orgLeaderboard} />
          </TabsContent>
        </Tabs>

        {/* Volunteer Organization Dialog */}
        <Dialog open={showVolunteerDialog} onOpenChange={setShowVolunteerDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Update User Details</DialogTitle>
              <DialogDescription>
                Modify role and organization for {editingVolunteer?.full_name}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="role">User Role</Label>
                <Select value={volunteerRole} onValueChange={(value: "volunteer" | "admin") => setVolunteerRole(value)}>
                  <SelectTrigger id="role">
                    <SelectValue placeholder="Select role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="volunteer">Volunteer</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="organization">Organization</Label>
                <Select 
                  value={volunteerOrgId || "none"} 
                  onValueChange={(value) => setVolunteerOrgId(value === "none" ? "" : value)}
                >
                  <SelectTrigger id="organization">
                    <SelectValue placeholder="Select organization" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No Organization</SelectItem>
                    {organizations.map((org) => (
                      <SelectItem key={org.id} value={org.id}>
                        {org.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowVolunteerDialog(false);
                    setEditingVolunteer(null);
                    setVolunteerOrgId("none");
                    setVolunteerRole("volunteer");
                    setIsAddingNewOrg(false);
                  }}
                  className="flex-1"
                  disabled={loading}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleUpdateVolunteerOrg}
                  className="flex-1"
                  disabled={loading}
                >
                  {loading ? "Updating..." : "Update"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Trash Item Dialog */}
        <Dialog
          open={showItemDialog}
          onOpenChange={(open) => {
            setShowItemDialog(open);
            if (!open) resetItemForm();
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingItem ? "Edit Trash Item" : "Add New Trash Item"}
              </DialogTitle>
              <DialogDescription>
                Configure the item name, category, and point value
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="itemImage">Item Image</Label>
                {itemImagePreview && (
                  <div className="mb-2">
                    <img 
                      src={itemImagePreview} 
                      alt="Preview" 
                      className="w-32 h-32 object-cover rounded border"
                    />
                  </div>
                )}
                <Input
                  id="itemImage"
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                />
                <p className="text-xs text-muted-foreground">
                  Upload an image for this trash item (JPG, PNG, WEBP)
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="itemName">Item Name *</Label>
                <Input
                  id="itemName"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g., Plastic Bottles"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="itemCategory">Category *</Label>
                <Input
                  id="itemCategory"
                  value={itemCategory}
                  onChange={(e) => setItemCategory(e.target.value)}
                  placeholder="e.g., plastic"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="itemPoints">Points *</Label>
                <Input
                  id="itemPoints"
                  type="number"
                  value={itemPoints}
                  onChange={(e) => setItemPoints(e.target.value)}
                  placeholder="e.g., 5"
                  min="0"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="itemIcon">Icon Name (optional)</Label>
                <Input
                  id="itemIcon"
                  value={itemIcon}
                  onChange={(e) => setItemIcon(e.target.value)}
                  placeholder="e.g., Container, Package, Recycle"
                />
              </div>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowItemDialog(false);
                    resetItemForm();
                  }}
                  className="flex-1"
                  disabled={loading}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveTrashItem}
                  className="flex-1"
                  disabled={loading}
                >
                  {loading ? "Saving..." : editingItem ? "Update" : "Create"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Create Organization Dialog */}
        <Dialog open={showCreateOrgDialog} onOpenChange={setShowCreateOrgDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create New Organization</DialogTitle>
              <DialogDescription>
                Enter a name for the new organization. You can assign users to it from the Volunteers tab.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="newOrgName">Organization Name *</Label>
                <Input
                  id="newOrgName"
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                  placeholder="e.g., Green Earth Initiative"
                />
              </div>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowCreateOrgDialog(false);
                    setNewOrgName("");
                  }}
                  className="flex-1"
                  disabled={loading}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleCreateOrganization}
                  className="flex-1"
                  disabled={loading}
                >
                  Create
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Rename Organization Dialog */}
        <Dialog open={showRenameOrgDialog} onOpenChange={setShowRenameOrgDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Rename Organization</DialogTitle>
              <DialogDescription>
                Change the name of "{selectedOrg}". All users in this organization will be updated.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="renameOrgName">New Organization Name *</Label>
                <Input
                  id="renameOrgName"
                  value={renameOrgNewName}
                  onChange={(e) => setRenameOrgNewName(e.target.value)}
                  placeholder="Enter new organization name"
                />
              </div>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowRenameOrgDialog(false);
                    setSelectedOrg("");
                    setRenameOrgNewName("");
                  }}
                  className="flex-1"
                  disabled={loading}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleRenameOrganization}
                  className="flex-1"
                  disabled={loading}
                >
                  {loading ? "Renaming..." : "Rename"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Organization Dialog */}
        <Dialog open={showDeleteOrgDialog} onOpenChange={setShowDeleteOrgDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Remove Organization</DialogTitle>
              <DialogDescription>
                Remove "{selectedOrg}"? All users in this organization will be set to "No Organization".
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="bg-muted p-4 rounded-lg">
                <p className="text-sm text-muted-foreground">
                  {volunteers.filter(v => v.organization === selectedOrg).length} user(s) will be affected by this change.
                </p>
              </div>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowDeleteOrgDialog(false);
                    setSelectedOrg("");
                  }}
                  className="flex-1"
                  disabled={loading}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleDeleteOrganization}
                  className="flex-1"
                  disabled={loading}
                >
                  {loading ? "Removing..." : "Remove"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
};

export default SuperAdmin;
