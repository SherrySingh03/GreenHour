import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Leaf, LogOut, Users, Calendar, TrendingUp, Plus, CheckCircle, XCircle, Clock, Eye, Ban } from "lucide-react";
import { Leaderboard } from "@/components/Leaderboard";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

interface Event {
  id: string;
  title: string;
  date: string;
  endDate: string;
  time: string;
  description: string;
  location: string;
  status: string;
}

type ItemStatus = "pending" | "approved" | "rejected";

interface LoggedItem {
  id: string;
  item: string;
  points: number;
  status: ItemStatus;
  submittedAt: string;
  userName: string;
  photo?: string;
  eventName?: string;
}

const Admin = () => {
  const navigate = useNavigate();
  const [events, setEvents] = useState<Event[]>([]);
  const [pendingSubmissions, setPendingSubmissions] = useState<LoggedItem[]>([]);
  const [newEvent, setNewEvent] = useState({
    title: "",
    date: "",
    endDate: "",
    time: "",
    description: "",
    location: "",
  });
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [totalVolunteers, setTotalVolunteers] = useState(0);
  const [processingItems, setProcessingItems] = useState<Set<string>>(new Set());
  const [viewingSubmission, setViewingSubmission] = useState<LoggedItem | null>(null);
  const [adminName, setAdminName] = useState("");
  const [adminOrganization, setAdminOrganization] = useState("");
  const [leaderboard, setLeaderboard] = useState<Array<{
    userId: string;
    fullName: string;
    totalPoints: number;
    totalSubmissions: number;
    rank: number;
  }>>([]);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        navigate("/login");
        return;
      }

      // Check user role
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();

      // If user doesn't have admin role, redirect to dashboard
      if (!roleData) {
        navigate("/dashboard");
        return;
      }

      // Get admin profile
      const { data: profileData } = await supabase
        .from("profiles")
        .select("full_name, organization")
        .eq("id", user.id)
        .maybeSingle();

      const name = profileData?.full_name || user.email?.split('@')[0] || "Admin";
      setAdminName(name);
      setAdminOrganization(profileData?.organization || "");

      loadPendingSubmissions();
      loadEvents();
      loadVolunteerCount();
      loadLeaderboard(profileData?.organization || "");
    };

    checkAuth();

    // Set up real-time listener for role changes
    const setupRoleListener = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const channel = supabase
        .channel('admin-role-changes')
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
            } else if (newRole === 'super_admin') {
              toast.info("Your role has been changed to Super Admin. Redirecting...");
              setTimeout(() => navigate("/super-admin"), 2000);
            }
          }
        )
        .subscribe();

      return channel;
    };

    const channelPromise = setupRoleListener();

    // Set up real-time listener for collection logs changes (for leaderboard)
    const setupCollectionLogsListener = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const channel = supabase
        .channel('admin-collection-logs-changes')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'collection_logs'
          },
          (payload) => {
            console.log('Collection log changed:', payload);
            // Reload pending submissions and leaderboard
            loadPendingSubmissions();
            if (adminOrganization) {
              loadLeaderboard(adminOrganization);
            }
          }
        )
        .subscribe();

      return channel;
    };

    const collectionLogsChannelPromise = setupCollectionLogsListener();

    return () => {
      channelPromise.then(channel => {
        if (channel) supabase.removeChannel(channel);
      });
      collectionLogsChannelPromise.then(channel => {
        if (channel) supabase.removeChannel(channel);
      });
    };
  }, [navigate]);

  const loadVolunteerCount = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Get admin's organization
    const { data: adminProfile } = await supabase
      .from("profiles")
      .select("organization")
      .eq("id", user.id)
      .maybeSingle();

    if (!adminProfile?.organization) {
      // If admin has no organization, count all volunteers
      const { count, error } = await supabase
        .from("user_roles")
        .select("*", { count: 'exact', head: true })
        .eq("role", "volunteer");

      if (!error && count !== null) {
        setTotalVolunteers(count);
      }
      return;
    }

    // Count volunteers from the same organization
    const { data: volunteers, error } = await supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", "volunteer");

    if (error || !volunteers) return;

    const volunteerIds = volunteers.map(v => v.user_id);
    
    const { count } = await supabase
      .from("profiles")
      .select("*", { count: 'exact', head: true })
      .in("id", volunteerIds)
      .eq("organization", adminProfile.organization);

    if (count !== null) {
      setTotalVolunteers(count);
    }
  };

  const loadEvents = async () => {
    const { data, error } = await supabase
      .from("events")
      .select("*")
      .order("event_date", { ascending: true });

    if (error) {
      console.error("Error loading events:", error);
      return;
    }

    const formattedEvents: Event[] = data?.map(event => ({
      id: event.id,
      title: event.title,
      date: event.event_date,
      endDate: event.end_date,
      time: event.event_time,
      description: event.description || "",
      location: event.location || "",
      status: event.status || "active",
    })) || [];

    // Sort events: ongoing first, then active/upcoming, then completed, then cancelled
    const sortedEvents = formattedEvents.sort((a, b) => {
      const now = new Date();
      const aDateTime = new Date(`${a.date}T${a.time}`);
      const bDateTime = new Date(`${b.date}T${b.time}`);
      
      const aIsOngoing = a.status === "active" && aDateTime <= now;
      const bIsOngoing = b.status === "active" && bDateTime <= now;
      const aIsActive = a.status === "active" && aDateTime > now;
      const bIsActive = b.status === "active" && bDateTime > now;
      
      // Priority: ongoing > active > completed > cancelled
      if (aIsOngoing && !bIsOngoing) return -1;
      if (!aIsOngoing && bIsOngoing) return 1;
      if (aIsActive && !bIsActive) return -1;
      if (!aIsActive && bIsActive) return 1;
      
      // Within same category, sort by status then by date
      const statusOrder: Record<string, number> = { active: 0, completed: 1, cancelled: 2 };
      const statusDiff = (statusOrder[a.status] || 3) - (statusOrder[b.status] || 3);
      if (statusDiff !== 0) return statusDiff;
      
      return aDateTime.getTime() - bDateTime.getTime();
    });

    setEvents(sortedEvents);
  };

  const loadPendingSubmissions = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Get admin's organization
    const { data: adminProfile } = await supabase
      .from("profiles")
      .select("organization")
      .eq("id", user.id)
      .maybeSingle();

    // Fetch pending collection logs
    const { data: logs, error: logsError } = await supabase
      .from("collection_logs")
      .select("*")
      .eq("status", "pending")
      .order("created_at", { ascending: false });

    if (logsError) {
      console.error("Error loading pending submissions:", logsError);
      toast.error("Failed to load pending submissions");
      return;
    }

    if (!logs || logs.length === 0) {
      setPendingSubmissions([]);
      return;
    }

    // Get unique user IDs and event IDs
    const userIds = [...new Set(logs.map(log => log.user_id))];
    const eventIds = [...new Set(logs.map(log => log.event_id).filter(Boolean))];

    // Fetch all profiles for these users
    let profileQuery = supabase
      .from("profiles")
      .select("id, full_name, organization")
      .in("id", userIds);

    // Filter by organization if admin has one
    if (adminProfile?.organization) {
      profileQuery = profileQuery.eq("organization", adminProfile.organization);
    }

    const { data: profiles, error: profilesError } = await profileQuery;

    if (profilesError) {
      console.error("Error loading profiles:", profilesError);
    }

    // Fetch events if there are any event IDs
    const eventMap = new Map<string, string>();
    if (eventIds.length > 0) {
      const { data: eventsData } = await supabase
        .from("events")
        .select("id, title")
        .in("id", eventIds);
      
      eventsData?.forEach(event => {
        eventMap.set(event.id, event.title);
      });
    }

    // Create a map of user_id to full_name
    const userMap = new Map(
      profiles?.map(p => [p.id, p.full_name]) || []
    );

    // Filter logs to only include those from users in the same organization
    const filteredLogs = adminProfile?.organization 
      ? logs.filter(log => userMap.has(log.user_id))
      : logs;

    // Format submissions with user names
    const formattedSubmissions: LoggedItem[] = filteredLogs.map((item: any) => {
      const userName = userMap.get(item.user_id) || "Unknown User";
      
      // Handle multi-item logs (new format)
      if (item.items && Array.isArray(item.items)) {
        const itemsList = item.items.map((i: any) => `${i.item_type} (x${i.quantity})`).join(", ");
        return {
          id: item.id,
          item: itemsList,
          points: item.points,
          status: item.status as ItemStatus,
          submittedAt: item.submitted_at || item.created_at || new Date().toISOString(),
          userName,
          photo: item.photo_url || undefined,
          eventName: item.event_id ? eventMap.get(item.event_id) : undefined,
        };
      }
      // Handle single-item logs (old format for backward compatibility)
      return {
        id: item.id,
        item: item.item_type || "Unknown item",
        points: item.points,
        status: item.status as ItemStatus,
        submittedAt: item.submitted_at || item.created_at || new Date().toISOString(),
        userName,
        photo: item.photo_url || undefined,
        eventName: item.event_id ? eventMap.get(item.event_id) : undefined,
      };
    });

    setPendingSubmissions(formattedSubmissions);
  };

  const handleApprove = async (submissionId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    setProcessingItems(prev => new Set(prev).add(submissionId));
    toast.loading("Approving item...", { id: `approve-${submissionId}` });

    const { error } = await supabase
      .from("collection_logs")
      .update({ 
        status: "approved",
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", submissionId);

    setProcessingItems(prev => {
      const newSet = new Set(prev);
      newSet.delete(submissionId);
      return newSet;
    });
    toast.dismiss(`approve-${submissionId}`);

    if (error) {
      console.error("Error approving item:", error);
      toast.error("Failed to approve item", {
        description: "There was an error processing the approval.",
      });
      return;
    }

    setViewingSubmission(null);
    loadPendingSubmissions();
    toast.success("✅ Item approved!", {
      description: "Volunteer has been awarded points.",
      duration: 4000,
    });
  };

  const handleReject = async (submissionId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    setProcessingItems(prev => new Set(prev).add(submissionId));
    toast.loading("Rejecting item...", { id: `reject-${submissionId}` });

    const { error } = await supabase
      .from("collection_logs")
      .update({ 
        status: "rejected",
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", submissionId);

    setProcessingItems(prev => {
      const newSet = new Set(prev);
      newSet.delete(submissionId);
      return newSet;
    });
    toast.dismiss(`reject-${submissionId}`);

    if (error) {
      console.error("Error rejecting item:", error);
      toast.error("Failed to reject item", {
        description: "There was an error processing the rejection.",
      });
      return;
    }

    setViewingSubmission(null);
    loadPendingSubmissions();
    toast.error("❌ Item rejected", {
      description: "The submission has been declined.",
      duration: 4000,
    });
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    localStorage.clear();
    navigate("/");
    toast.info("Logged out successfully");
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    if (newEvent.title && newEvent.date && newEvent.endDate && newEvent.time && newEvent.description) {
      // Validate end date is after start date
      if (new Date(newEvent.endDate) < new Date(newEvent.date)) {
        toast.error("End date must be after start date");
        return;
      }

      const eventData: any = {
        title: newEvent.title,
        event_date: newEvent.date,
        end_date: newEvent.endDate,
        event_time: newEvent.time,
        description: newEvent.description,
        location: newEvent.location,
        created_by: user.id,
        status: "active",
      };

      // Add organization if admin has one
      if (adminOrganization) {
        eventData.organization = adminOrganization;
      }

      const { error } = await supabase
        .from("events")
        .insert(eventData);

      if (error) {
        console.error("Error creating event:", error);
        toast.error("Failed to create event");
        return;
      }
      
      loadEvents();
      setNewEvent({ title: "", date: "", endDate: "", time: "", description: "", location: "" });
      setDialogOpen(false);
      toast.success("Event created successfully!");
    }
  };

  const handleUpdateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!editingEvent) return;

    // Validate end date is after start date
    if (new Date(editingEvent.endDate) < new Date(editingEvent.date)) {
      toast.error("End date must be after start date");
      return;
    }

    const { error } = await supabase
      .from("events")
      .update({
        title: editingEvent.title,
        event_date: editingEvent.date,
        end_date: editingEvent.endDate,
        event_time: editingEvent.time,
        description: editingEvent.description,
        location: editingEvent.location,
      })
      .eq("id", editingEvent.id);

    if (error) {
      console.error("Error updating event:", error);
      toast.error("Failed to update event");
      return;
    }

    loadEvents();
    setEditingEvent(null);
    setEditDialogOpen(false);
    toast.success("Event updated successfully!");
  };

  const handleCompleteEvent = async (eventId: string) => {
    const { error } = await supabase
      .from("events")
      .update({ status: "completed" })
      .eq("id", eventId);

    if (error) {
      console.error("Error completing event:", error);
      toast.error("Failed to complete event");
      return;
    }

    loadEvents();
    toast.success("Event marked as completed!");
  };

  const handleCancelEvent = async (eventId: string) => {
    const { error } = await supabase
      .from("events")
      .update({ status: "cancelled" })
      .eq("id", eventId);

    if (error) {
      console.error("Error cancelling event:", error);
      toast.error("Failed to cancel event");
      return;
    }

    loadEvents();
    toast.error("Event cancelled");
  };

  const loadLeaderboard = async (organization: string) => {
    console.log('Admin: Loading leaderboard for organization:', organization);
    
    if (!organization) {
      console.log("Admin: No organization set, skipping leaderboard");
      setLeaderboard([]);
      return;
    }

    try {
      // First, get all profiles from the organization
      const { data: profilesData, error: profilesError } = await supabase
        .from("profiles")
        .select("id, full_name")
        .eq("organization", organization);

      if (profilesError) {
        console.error("Admin: Error loading profiles:", profilesError);
        return;
      }

      if (!profilesData || profilesData.length === 0) {
        console.log("Admin: No profiles found for organization:", organization);
        setLeaderboard([]);
        return;
      }

      // Get user IDs from profiles (profiles.id maps to collection_logs.user_id)
      const userIds = profilesData.map(p => p.id).filter(Boolean);

      if (userIds.length === 0) {
        console.log("Admin: No user IDs found in profiles");
        setLeaderboard([]);
        return;
      }

      // Get admin and super_admin users to exclude from leaderboard
      const { data: adminRoles } = await supabase
        .from("user_roles")
        .select("user_id")
        .in("role", ["admin", "super_admin"])
        .in("user_id", userIds);

      const adminUserIds = new Set(adminRoles?.map(r => r.user_id) || []);

      // Filter out admin users from profiles to get only volunteers
      const volunteerIds = userIds.filter(id => !adminUserIds.has(id));

      if (volunteerIds.length === 0) {
        console.log("Admin: No volunteer users found in organization");
        setLeaderboard([]);
        return;
      }

      // Get all approved collection logs for volunteer users only
      const { data: logsData, error: logsError } = await supabase
        .from("collection_logs")
        .select("user_id, points")
        .eq("status", "approved")
        .in("user_id", volunteerIds);

      console.log('Admin: Leaderboard query results:', { 
        profilesCount: profilesData.length, 
        volunteerCount: volunteerIds.length,
        logsCount: logsData?.length,
        logsError, 
        organization 
      });

      if (logsError) {
        console.error("Admin: Error loading collection logs:", logsError);
        return;
      }

      // Create a map of user_id to full_name for volunteers only
      const userMap = new Map(
        profilesData
          .filter(p => !adminUserIds.has(p.id))
          .map(p => [p.id, p.full_name || "Unknown"])
      );

      // Initialize all volunteer users with 0 points
      const userPoints = new Map<string, { fullName: string; totalPoints: number; totalSubmissions: number }>();
      profilesData.forEach(profile => {
        if (!adminUserIds.has(profile.id)) {
          userPoints.set(profile.id, {
            fullName: profile.full_name || "Unknown",
            totalPoints: 0,
            totalSubmissions: 0,
          });
        }
      });

      // Aggregate points from approved submissions
      logsData?.forEach((log: any) => {
        const userId = log.user_id;
        const points = log.points || 0;
        
        if (userPoints.has(userId)) {
          const existing = userPoints.get(userId)!;
          userPoints.set(userId, {
            ...existing,
            totalPoints: existing.totalPoints + points,
            totalSubmissions: existing.totalSubmissions + 1,
          });
        }
      });

      // Convert to array and sort by points (show all volunteers, not just top 10)
      const leaderboardData = Array.from(userPoints.entries())
        .map(([userId, data]) => ({
          userId,
          fullName: data.fullName,
          totalPoints: data.totalPoints,
          totalSubmissions: data.totalSubmissions,
          rank: 0,
        }))
        .sort((a, b) => b.totalPoints - a.totalPoints)
        .map((entry, index) => ({
          ...entry,
          rank: index + 1,
        }));

      console.log('Admin: Setting leaderboard data:', leaderboardData);
      setLeaderboard(leaderboardData);
    } catch (error) {
      console.error("Admin: Error loading leaderboard:", error);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-muted to-background">
      <header className="border-b bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Leaf className="w-6 h-6 text-primary" />
            <h1 className="text-xl font-bold">Admin Panel</h1>
          </div>
          <Button variant="ghost" size="sm" onClick={handleLogout}>
            <LogOut className="w-4 h-4 mr-2" />
            Logout
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="mb-8">
          <h2 className="text-3xl font-bold mb-2">Welcome, {adminName}!</h2>
          <div className="flex items-center gap-2 flex-wrap mb-2">
            {adminOrganization ? (
              <Badge variant="default" className="text-sm px-3 py-1">
                <Users className="w-3 h-3 mr-1" />
                {adminOrganization}
              </Badge>
            ) : (
              <Badge variant="outline" className="text-sm px-3 py-1">
                <Users className="w-3 h-3 mr-1" />
                No Organization
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground">Manage events and track volunteer activity</p>
        </div>

        <div className="grid md:grid-cols-4 gap-6 mb-8">
          <Card className="shadow-md hover:shadow-lg transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Total Volunteers</CardTitle>
              <Users className="w-4 h-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-primary">{totalVolunteers}</div>
              <p className="text-xs text-muted-foreground mt-1">Registered volunteers</p>
            </CardContent>
          </Card>

          <Card className="shadow-md hover:shadow-lg transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Active Events</CardTitle>
              <Calendar className="w-4 h-4 text-secondary" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-secondary">{events.filter(e => e.status === "active").length}</div>
              <p className="text-xs text-muted-foreground mt-1">Ongoing events</p>
            </CardContent>
          </Card>

          <Card className="shadow-md hover:shadow-lg transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Completed Events</CardTitle>
              <TrendingUp className="w-4 h-4 text-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-accent">{events.filter(e => e.status === "completed").length}</div>
              <p className="text-xs text-muted-foreground mt-1">Finished events</p>
            </CardContent>
          </Card>

          <Card className="shadow-md hover:shadow-lg transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Pending Approvals</CardTitle>
              <Clock className="w-4 h-4 text-orange-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-orange-500">{pendingSubmissions.length}</div>
              <p className="text-xs text-muted-foreground mt-1">Awaiting review</p>
            </CardContent>
          </Card>
        </div>

        <Card className="shadow-lg mb-8">
          <CardHeader>
            <CardTitle className="text-xl">Pending Item Approvals</CardTitle>
            <CardDescription>Review and approve volunteer submissions</CardDescription>
          </CardHeader>
          <CardContent>
            {pendingSubmissions.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No pending submissions</p>
            ) : (
              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
                {pendingSubmissions.map((submission) => {
                  const isProcessing = processingItems.has(submission.id);
                  return (
                    <div 
                      key={submission.id} 
                      className={`flex items-center justify-between p-4 bg-muted/50 rounded-lg gap-4 transition-all duration-300 ${
                        isProcessing ? 'opacity-60 scale-[0.98]' : 'hover:bg-muted/70'
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <p className="font-medium">{submission.item}</p>
                        <p className="text-sm text-muted-foreground">
                          Submitted by <span className="font-medium">{submission.userName}</span>
                        </p>
                        {submission.eventName && (
                          <p className="text-sm text-primary font-medium">
                            🎯 Event: {submission.eventName}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {new Date(submission.submittedAt).toLocaleDateString()} at {new Date(submission.submittedAt).toLocaleTimeString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <Badge variant="secondary">{submission.points} pts</Badge>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setViewingSubmission(submission)}
                        >
                          <Eye className="w-4 h-4 mr-1" />
                          View
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="mb-8">
          <Leaderboard 
            entries={leaderboard}
            organization={adminOrganization}
            currentUserName={adminName}
            showEmpty={true}
          />
        </div>

        <Dialog open={!!viewingSubmission} onOpenChange={(open) => !open && setViewingSubmission(null)}>
          <DialogContent className="sm:max-w-[600px] max-h-[90vh] flex flex-col">
            <DialogHeader>
              <DialogTitle>Review Submission</DialogTitle>
              <DialogDescription>
                Review the photo and approve or reject this collection
              </DialogDescription>
            </DialogHeader>
            {viewingSubmission && (
              <>
                <div className="space-y-4 mt-4 overflow-y-auto pr-2">
                  <div className="space-y-2">
                    <Label>Items</Label>
                    <p className="font-medium">{viewingSubmission.item}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Submitted By</Label>
                      <p className="text-sm">{viewingSubmission.userName}</p>
                    </div>
                    <div className="space-y-2">
                      <Label>Points</Label>
                      <p className="text-sm">
                        <Badge variant="secondary">{viewingSubmission.points} pts</Badge>
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Submitted At</Label>
                    <p className="text-sm">
                      {new Date(viewingSubmission.submittedAt).toLocaleDateString()} at {new Date(viewingSubmission.submittedAt).toLocaleTimeString()}
                    </p>
                  </div>
                  {viewingSubmission.eventName && (
                    <div className="space-y-2">
                      <Label>Registered Event</Label>
                      <p className="text-sm font-medium text-primary">
                        🎯 {viewingSubmission.eventName}
                      </p>
                    </div>
                  )}
                  {viewingSubmission.photo && (
                    <div className="space-y-2">
                      <Label>Photo Evidence</Label>
                      <div className="border rounded-lg overflow-hidden bg-muted">
                        <img 
                          src={viewingSubmission.photo} 
                          alt="Collection evidence" 
                          className="w-full h-auto max-h-[250px] object-contain"
                        />
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex gap-3 pt-4 border-t mt-4">
                  <Button
                    className="flex-1"
                    variant="default"
                    onClick={() => handleApprove(viewingSubmission.id)}
                    disabled={processingItems.has(viewingSubmission.id)}
                  >
                    {processingItems.has(viewingSubmission.id) ? (
                      <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin mr-2" />
                    ) : (
                      <CheckCircle className="w-4 h-4 mr-2" />
                    )}
                    Approve
                  </Button>
                  <Button
                    className="flex-1"
                    variant="destructive"
                    onClick={() => handleReject(viewingSubmission.id)}
                    disabled={processingItems.has(viewingSubmission.id)}
                  >
                    {processingItems.has(viewingSubmission.id) ? (
                      <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin mr-2" />
                    ) : (
                      <XCircle className="w-4 h-4 mr-2" />
                    )}
                    Reject
                  </Button>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>

        <Card className="shadow-lg">
          <CardHeader>
            <div className="flex justify-between items-center">
              <div>
                <CardTitle className="text-xl">Event Management</CardTitle>
                <CardDescription>Create and manage cleanup events</CardDescription>
              </div>
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="gap-2">
                    <Plus className="w-4 h-4" />
                    Create Event
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[500px]">
                  <DialogHeader>
                    <DialogTitle>Create New Event</DialogTitle>
                    <DialogDescription>
                      Schedule a new cleanup or recycling event for volunteers
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleCreateEvent} className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label htmlFor="title">Event Title</Label>
                      <Input
                        id="title"
                        value={newEvent.title}
                        onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                        required
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="date">Start Date</Label>
                        <Input
                          id="date"
                          type="date"
                          value={newEvent.date}
                          onChange={(e) => setNewEvent({ ...newEvent, date: e.target.value })}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="endDate">End Date</Label>
                        <Input
                          id="endDate"
                          type="date"
                          value={newEvent.endDate}
                          onChange={(e) => setNewEvent({ ...newEvent, endDate: e.target.value })}
                          min={newEvent.date}
                          required
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="time">Time</Label>
                      <Input
                        id="time"
                        type="time"
                        value={newEvent.time}
                        onChange={(e) => setNewEvent({ ...newEvent, time: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="location">Location</Label>
                      <Input
                        id="location"
                        value={newEvent.location}
                        onChange={(e) => setNewEvent({ ...newEvent, location: e.target.value })}
                        placeholder="Event location"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="description">Description</Label>
                      <Textarea
                        id="description"
                        value={newEvent.description}
                        onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })}
                        required
                      />
                    </div>
                    <Button type="submit" className="w-full">Create Event</Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
              {events.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">No events created yet.</p>
              ) : (
                events.map((event) => {
                  const eventDateTime = new Date(`${event.date}T${event.time}`);
                  const isOngoing = event.status === "active" && eventDateTime <= new Date();
                  const isActive = event.status === "active" && eventDateTime > new Date();
                  
                  return (
                  <div key={event.id} className="p-4 border rounded-lg hover:bg-muted/50 transition-colors">
                    <div className="flex justify-between items-start mb-2 gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h4 className="font-semibold text-lg">{event.title}</h4>
                          <Badge 
                            variant={
                              event.status === "completed" ? "default" : 
                              event.status === "cancelled" ? "destructive" : 
                              "secondary"
                            }
                            className="text-xs"
                          >
                            {event.status === "completed" ? "Completed" : 
                             event.status === "cancelled" ? "Cancelled" : 
                             isOngoing ? "Ongoing" : "Active"}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          📅 {new Date(event.date).toLocaleDateString()} - {new Date(event.endDate).toLocaleDateString()} • ⏰ {event.time}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          📍 {event.location}
                        </p>
                        <p className="text-sm mt-2">{event.description}</p>
                      </div>
                      {event.status === "active" && (
                        <div className="flex gap-2 flex-shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingEvent(event);
                              setEditDialogOpen(true);
                            }}
                          >
                            <Eye className="w-4 h-4 mr-1" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="default"
                            onClick={() => handleCompleteEvent(event.id)}
                          >
                            <CheckCircle className="w-4 h-4 mr-1" />
                            Complete
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleCancelEvent(event.id)}
                          >
                            <Ban className="w-4 h-4 mr-1" />
                            Cancel
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>

        {/* Edit Event Dialog */}
        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Edit Event</DialogTitle>
              <DialogDescription>
                Update event details
              </DialogDescription>
            </DialogHeader>
            {editingEvent && (
              <form onSubmit={handleUpdateEvent} className="space-y-4 mt-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-title">Event Title</Label>
                  <Input
                    id="edit-title"
                    value={editingEvent.title}
                    onChange={(e) => setEditingEvent({ ...editingEvent, title: e.target.value })}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="edit-date">Start Date</Label>
                    <Input
                      id="edit-date"
                      type="date"
                      value={editingEvent.date}
                      onChange={(e) => setEditingEvent({ ...editingEvent, date: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="edit-endDate">End Date</Label>
                    <Input
                      id="edit-endDate"
                      type="date"
                      value={editingEvent.endDate}
                      onChange={(e) => setEditingEvent({ ...editingEvent, endDate: e.target.value })}
                      min={editingEvent.date}
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-time">Time</Label>
                  <Input
                    id="edit-time"
                    type="time"
                    value={editingEvent.time}
                    onChange={(e) => setEditingEvent({ ...editingEvent, time: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-location">Location</Label>
                  <Input
                    id="edit-location"
                    value={editingEvent.location}
                    onChange={(e) => setEditingEvent({ ...editingEvent, location: e.target.value })}
                    placeholder="Event location"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-description">Description</Label>
                  <Textarea
                    id="edit-description"
                    value={editingEvent.description}
                    onChange={(e) => setEditingEvent({ ...editingEvent, description: e.target.value })}
                    required
                  />
                </div>
                <Button type="submit" className="w-full">Update Event</Button>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
};

export default Admin;