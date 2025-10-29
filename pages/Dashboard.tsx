import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Leaf, Award, Calendar, LogOut, Trash2, Recycle, Container, Package, Clock, Plus, Minus, Camera, Check, Star, Sparkles, Crown, Trophy, Users } from "lucide-react";
import { Leaderboard } from "@/components/Leaderboard";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { uploadCompressedImage } from "@/lib/imageCompression";
import plasticBottleImg from "@/assets/trash/plastic-bottle.png";
import paperCardboardImg from "@/assets/trash/paper-cardboard.png";
import metalCansImg from "@/assets/trash/metal-cans.png";
import glassItemsImg from "@/assets/trash/glass-items.png";
import organicWasteImg from "@/assets/trash/organic-waste.png";
import eWasteImg from "@/assets/trash/e-waste.png";

interface TrashItem {
  id: string;
  name: string;
  points: number;
  category: string;
  icon_name: string | null;
  image_url: string | null;
  icon?: any;
  image?: string;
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

interface EventRegistration {
  eventId: string;
  userName: string;
  registeredAt: string;
}

interface BadgeTier {
  name: string;
  minPoints: number;
  maxPoints: number | null;
  icon: any;
  color: string;
  bgColor: string;
}

interface LeaderboardEntry {
  userId: string;
  fullName: string;
  totalPoints: number;
  totalSubmissions: number;
  rank: number;
}

const badgeTiers: BadgeTier[] = [
  { name: "Beginner", minPoints: 0, maxPoints: 50, icon: Leaf, color: "text-green-600", bgColor: "bg-green-100" },
  { name: "Eco Warrior", minPoints: 51, maxPoints: 150, icon: Star, color: "text-blue-600", bgColor: "bg-blue-100" },
  { name: "Green Champion", minPoints: 151, maxPoints: 300, icon: Sparkles, color: "text-purple-600", bgColor: "bg-purple-100" },
  { name: "Sustainability Hero", minPoints: 301, maxPoints: 500, icon: Trophy, color: "text-orange-600", bgColor: "bg-orange-100" },
  { name: "Planet Savior", minPoints: 501, maxPoints: null, icon: Crown, color: "text-yellow-600", bgColor: "bg-yellow-100" },
];

const upcomingEvents: Event[] = [
  {
    id: "event-1",
    title: "Campus Cleanup Drive",
    date: "2024-03-25",
    endDate: "2024-03-25",
    time: "9:00 AM",
    description: "Join us for a campus-wide cleanup initiative!",
    location: "Main Campus Ground",
    status: "active"
  },
  {
    id: "event-2",
    title: "Recycling Workshop",
    date: "2024-03-30",
    endDate: "2024-03-30",
    time: "2:00 PM",
    description: "Learn creative ways to recycle and upcycle materials.",
    location: "Student Center Hall",
    status: "active"
  },
  {
    id: "event-3",
    title: "Beach Cleanup Day",
    date: "2024-04-05",
    endDate: "2024-04-05",
    time: "7:00 AM",
    description: "Help us clean the local beach and protect marine life.",
    location: "Sunset Beach",
    status: "active"
  }
];

const Dashboard = () => {
  const navigate = useNavigate();
  const [userName, setUserName] = useState("");
  const [userOrganization, setUserOrganization] = useState("");
  const [totalPoints, setTotalPoints] = useState(0);
  const [loggedItems, setLoggedItems] = useState<LoggedItem[]>([]);
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [itemQuantities, setItemQuantities] = useState<Record<string, number>>({});
  const [showPhotoDialog, setShowPhotoDialog] = useState(false);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [capturedPhotoFile, setCapturedPhotoFile] = useState<File | null>(null);
  const [registeredEvents, setRegisteredEvents] = useState<string[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [isLoggingItems, setIsLoggingItems] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [loggingProgress, setLoggingProgress] = useState(0);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [trashCategories, setTrashCategories] = useState<TrashItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

      // If user has admin role, redirect to admin panel
      if (roleData) {
        navigate("/admin");
        return;
      }

      // Get user profile
      const { data: profileData } = await supabase
        .from("profiles")
        .select("full_name, organization")
        .eq("id", user.id)
        .maybeSingle();

      const name = profileData?.full_name || user.email?.split('@')[0] || "Volunteer";
      setUserName(name);
      setUserOrganization(profileData?.organization || "");
      loadUserSubmissions(user.id);
      loadEventRegistrations(user.id);
      loadEvents();
      loadLeaderboard(profileData?.organization || "");
      loadTrashItems();
    };

    checkAuth();

    // Set up real-time listener for role changes
    const setupRoleListener = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const channel = supabase
        .channel('role-changes')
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
            
            if (newRole === 'admin') {
              toast.info("Your role has been changed to Admin. Redirecting...");
              setTimeout(() => navigate("/admin"), 2000);
            } else if (newRole === 'super_admin') {
              toast.info("Your role has been changed to Super Admin. Redirecting...");
              setTimeout(() => navigate("/super-admin"), 2000);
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

    // Set up real-time listener for collection logs changes (for leaderboard)
    const setupCollectionLogsListener = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const channel = supabase
        .channel('collection-logs-changes')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'collection_logs'
          },
          (payload) => {
            console.log('Collection log changed:', payload);
            // Reload user's own submissions
            loadUserSubmissions(user.id);
            // Reload leaderboard if user has organization
            if (userOrganization) {
              loadLeaderboard(userOrganization);
            }
          }
        )
        .subscribe();

      return channel;
    };

    // Set up real-time listener for profile changes (organization updates)
    const setupProfileListener = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const channel = supabase
        .channel('profile-changes')
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'profiles',
            filter: `id=eq.${user.id}`
          },
          (payload) => {
            console.log('Profile updated:', payload);
            const newOrganization = payload.new.organization;
            const newFullName = payload.new.full_name;
            
            // Update organization if changed
            if (newOrganization !== userOrganization) {
              setUserOrganization(newOrganization || "");
              toast.info(`Your organization has been updated to: ${newOrganization || "No Organization"}`);
              
              // Reload leaderboard with new organization
              if (newOrganization) {
                loadLeaderboard(newOrganization);
              } else {
                setLeaderboard([]);
              }
            }
            
            // Update name if changed
            if (newFullName && newFullName !== userName) {
              setUserName(newFullName);
            }
          }
        )
        .subscribe();

      return channel;
    };

    const roleChannelPromise = setupRoleListener();
    const trashItemsChannelPromise = setupTrashItemsListener();
    const collectionLogsChannelPromise = setupCollectionLogsListener();
    const profileChannelPromise = setupProfileListener();

    return () => {
      roleChannelPromise.then(channel => {
        if (channel) supabase.removeChannel(channel);
      });
      trashItemsChannelPromise.then(channel => {
        if (channel) supabase.removeChannel(channel);
      });
      collectionLogsChannelPromise.then(channel => {
        if (channel) supabase.removeChannel(channel);
      });
      profileChannelPromise.then(channel => {
        if (channel) supabase.removeChannel(channel);
      });
    };
  }, [navigate]);

  const loadEvents = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Get volunteer's organization
    const { data: volunteerProfile } = await supabase
      .from("profiles")
      .select("organization")
      .eq("id", user.id)
      .maybeSingle();

    // Get today's date in YYYY-MM-DD format
    const today = new Date().toISOString().split('T')[0];

    let query = supabase
      .from("events")
      .select("*")
      .gte("event_date", today)
      .order("event_date", { ascending: true });

    // Filter events by organization if volunteer has one
    if (volunteerProfile?.organization) {
      query = query.eq("organization", volunteerProfile.organization);
    }

    const { data, error } = await query;

    if (error) {
      console.error("Error loading events:", error);
      return;
    }

    const formattedEvents: Event[] = (data || []).map((event: any) => ({
      id: event.id,
      title: event.title,
      date: event.event_date,
      endDate: event.end_date,
      time: event.event_time,
      description: event.description || "",
      location: event.location || "",
      status: event.status || "active"
    }));

    setEvents(formattedEvents);
  };

  const loadTrashItems = async () => {
    const { data, error } = await supabase
      .from("trash_items")
      .select("*")
      .eq("is_active", true)
      .order("category");

    if (error) {
      console.error("Error loading trash items:", error);
      toast.error("Failed to load trash items");
      return;
    }

    // Map database items to component format with fallback images
    const mappedItems: TrashItem[] = (data || []).map(item => {
      // Map to legacy image if available
      let fallbackImage = paperCardboardImg;
      if (item.category === 'plastic') fallbackImage = plasticBottleImg;
      else if (item.category === 'paper') fallbackImage = paperCardboardImg;
      else if (item.category === 'metal') fallbackImage = metalCansImg;
      else if (item.category === 'glass') fallbackImage = glassItemsImg;
      else if (item.category === 'organic') fallbackImage = organicWasteImg;
      else if (item.category === 'electronic') fallbackImage = eWasteImg;

      return {
        id: item.id,
        name: item.name,
        points: item.points,
        category: item.category,
        icon_name: item.icon_name,
        image_url: item.image_url,
        image: item.image_url || fallbackImage,
        icon: Container, // Default icon
      };
    });

    // Sort items: "other" category always at the end
    const sortedItems = mappedItems.sort((a, b) => {
      if (a.category === 'other') return 1;
      if (b.category === 'other') return -1;
      return a.category.localeCompare(b.category);
    });

    setTrashCategories(sortedItems);
  };

  const loadEventRegistrations = async (userId: string) => {
    const { data, error } = await supabase
      .from("event_registrations")
      .select("event_id")
      .eq("user_id", userId);

    if (error) {
      console.error("Error loading event registrations:", error);
      return;
    }

    const eventIds = data?.map(reg => reg.event_id) || [];
    setRegisteredEvents(eventIds);
  };

  const loadLeaderboard = async (organization: string) => {
    console.log('Loading leaderboard for organization:', organization);
    
    if (!organization) {
      console.log("No organization set, skipping leaderboard");
      setLeaderboard([]);
      return;
    }

    try {
      // Get all profiles from the organization
      const { data: profilesData, error: profilesError } = await supabase
        .from("profiles")
        .select("id, full_name")
        .eq("organization", organization);

      if (profilesError) {
        console.error("Error loading profiles:", profilesError);
        return;
      }

      if (!profilesData || profilesData.length === 0) {
        console.log("No profiles found for organization:", organization);
        setLeaderboard([]);
        return;
      }

      // Get user IDs from profiles
      const userIds = profilesData.map(p => p.id).filter(Boolean);
      console.log('Total profiles in organization:', profilesData.length, 'userIds:', userIds);

      if (userIds.length === 0) {
        console.log("No user IDs found in profiles");
        setLeaderboard([]);
        return;
      }

      // Get ALL roles for these users
      const { data: allRoles } = await supabase
        .from("user_roles")
        .select("user_id, role")
        .in("user_id", userIds);

      console.log('All roles fetched:', allRoles);

      // Only include users who have ONLY the volunteer role (no admin or super_admin roles)
      const volunteerOnlyIds = new Set<string>();
      const userRolesMap = new Map<string, string[]>();
      
      // Build a map of user_id to array of roles
      allRoles?.forEach(roleEntry => {
        if (!userRolesMap.has(roleEntry.user_id)) {
          userRolesMap.set(roleEntry.user_id, []);
        }
        userRolesMap.get(roleEntry.user_id)!.push(roleEntry.role);
      });

      console.log('User roles map:', Object.fromEntries(userRolesMap));

      // Only add users who have volunteer role and NO admin/super_admin roles
      userIds.forEach(userId => {
        const roles = userRolesMap.get(userId) || [];
        const hasAdminRole = roles.some(r => r === 'admin' || r === 'super_admin');
        const hasVolunteerRole = roles.some(r => r === 'volunteer');
        
        console.log(`User ${userId}: roles=${roles}, hasVolunteer=${hasVolunteerRole}, hasAdmin=${hasAdminRole}`);
        
        if (hasVolunteerRole && !hasAdminRole) {
          volunteerOnlyIds.add(userId);
        }
      });

      const volunteerIds = Array.from(volunteerOnlyIds);
      console.log('Filtered volunteer IDs:', volunteerIds);

      if (volunteerIds.length === 0) {
        console.log("No volunteer users found in organization");
        setLeaderboard([]);
        return;
      }

      // Get all approved collection logs for volunteer users only
      const { data: logsData, error: logsError } = await supabase
        .from("collection_logs")
        .select("user_id, points")
        .eq("status", "approved")
        .in("user_id", volunteerIds);

      if (logsError) {
        console.error("Error loading collection logs:", logsError);
        return;
      }


      // Initialize all volunteer users with 0 points
      const userPoints = new Map<string, { fullName: string; totalPoints: number; totalSubmissions: number }>();
      const volunteerIdSet = new Set(volunteerIds);
      profilesData.forEach(profile => {
        if (volunteerIdSet.has(profile.id)) {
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

      // Convert to array, sort by points, and assign ranks
      const leaderboardData: LeaderboardEntry[] = Array.from(userPoints.entries())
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

      console.log('Setting leaderboard data:', leaderboardData);
      setLeaderboard(leaderboardData);
    } catch (error) {
      console.error("Error loading leaderboard:", error);
    }
  };

  const loadUserSubmissions = async (userId: string) => {
    const { data, error } = await supabase
      .from("collection_logs")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error loading submissions:", error);
      toast.error("Failed to load submissions");
      return;
    }

    // Fetch event titles separately if needed
    const eventIds = data?.map(item => item.event_id).filter(Boolean) || [];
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

    const formattedItems: LoggedItem[] = data?.map(item => {
      // Handle multi-item logs (new format)
      if (item.items && Array.isArray(item.items)) {
        const itemsList = item.items.map((i: any) => `${i.item_type} (x${i.quantity})`).join(", ");
        return {
          id: item.id,
          item: itemsList,
          points: item.points,
          status: item.status as ItemStatus,
          submittedAt: item.submitted_at || item.created_at || new Date().toISOString(),
          userName: userName,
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
        userName: userName,
        photo: item.photo_url || undefined,
        eventName: item.event_id ? eventMap.get(item.event_id) : undefined,
      };
    }) || [];

    setLoggedItems(formattedItems);
    
    // Calculate total points from approved items only
    const approvedPoints = formattedItems
      .filter((item: LoggedItem) => item.status === "approved")
      .reduce((sum: number, item: LoggedItem) => sum + item.points, 0);
    setTotalPoints(approvedPoints);
  };

  const handleToggleItem = (itemId: string) => {
    setSelectedItems(prev => {
      const isCurrentlySelected = prev.includes(itemId);
      if (isCurrentlySelected) {
        // Remove item and reset quantity
        setItemQuantities(q => {
          const newQ = { ...q };
          delete newQ[itemId];
          return newQ;
        });
        return prev.filter(id => id !== itemId);
      } else {
        // Add item with quantity 1
        setItemQuantities(q => ({ ...q, [itemId]: 1 }));
        return [...prev, itemId];
      }
    });
  };

  const handleQuantityChange = (itemId: string, change: number) => {
    setItemQuantities(prev => {
      const currentQty = prev[itemId] || 1;
      const newQty = Math.max(1, Math.min(99, currentQty + change));
      return { ...prev, [itemId]: newQty };
    });
  };

  const handleLogSelectedItems = () => {
    if (selectedItems.length === 0) {
      toast.error("Please select at least one item to log");
      return;
    }
    setShowPhotoDialog(true);
  };

  const handleCapturePhoto = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Store the file for upload
      setCapturedPhotoFile(file);
      
      // Create preview
      const reader = new FileReader();
      reader.onloadend = () => {
        setCapturedPhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleConfirmLog = async () => {
    if (!capturedPhoto || !capturedPhotoFile) {
      toast.error("Please take a photo of your collection first");
      return;
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      toast.error("You must be logged in to log items");
      return;
    }

    setIsLoggingItems(true);
    setLoggingProgress(0);
    toast.loading("Submitting your collection...", { id: "logging-items" });

    try {
      // Progress: Preparing data
      setLoggingProgress(25);

      const itemsToLog = trashCategories.filter(item => selectedItems.includes(item.id));
      const totalPointsToAdd = itemsToLog.reduce((sum, item) => {
        const qty = itemQuantities[item.id] || 1;
        return sum + (item.points * qty);
      }, 0);
      
      // Create items array for JSONB column
      const items = itemsToLog.map(item => {
        const qty = itemQuantities[item.id] || 1;
        return {
          item_type: item.name,
          quantity: qty,
          points: item.points * qty,
        };
      });

      // Progress: Compressing and uploading photo
      setLoggingProgress(40);
      const photoUrl = await uploadCompressedImage(capturedPhotoFile, user.id, supabase);

      // Progress: Saving to database
      setLoggingProgress(70);

      // Insert as a single collection log with multiple items
      const { error } = await supabase
        .from("collection_logs")
        .insert({
          user_id: user.id,
          items: items,
          points: totalPointsToAdd,
          status: "pending",
          photo_url: photoUrl,
          submitted_at: new Date().toISOString(),
          event_id: selectedEventId,
        });

      if (error) {
        throw error;
      }

      // Progress: Processing
      setLoggingProgress(90);

      await loadUserSubmissions(user.id);
      
      // Progress: Complete
      setLoggingProgress(100);
      
      // Small delay to show 100% before closing
      setTimeout(() => {
        setIsLoggingItems(false);
        setLoggingProgress(0);
        toast.dismiss("logging-items");
        
        setSelectedItems([]);
        setItemQuantities({});
        setCapturedPhoto(null);
        setCapturedPhotoFile(null);
        setShowPhotoDialog(false);
        setSelectedEventId(null);
        
        toast.success("🎉 Collection logged successfully!", {
          description: `${itemsToLog.length} item(s) submitted for ${totalPointsToAdd} points. Awaiting admin approval.`,
          duration: 5000,
        });
      }, 500);
    } catch (error: any) {
      console.error("Error logging items:", error);
      setIsLoggingItems(false);
      setLoggingProgress(0);
      toast.dismiss("logging-items");
      toast.error("Failed to log items. Please try again.", {
        description: error.message || "There was an error submitting your collection.",
      });
    }
  };

  const handleLogItem = (item: TrashItem) => {
    const newSubmission: LoggedItem = {
      id: `${Date.now()}-${Math.random()}`,
      item: item.name,
      points: item.points,
      status: "pending",
      submittedAt: new Date().toISOString(),
      userName: userName,
    };
    
    const allSubmissions = JSON.parse(localStorage.getItem("itemSubmissions") || "[]");
    allSubmissions.push(newSubmission);
    localStorage.setItem("itemSubmissions", JSON.stringify(allSubmissions));
    
    setLoggedItems([...loggedItems, newSubmission]);
    toast.success(`${item.name} logged!`, {
      description: "Waiting for admin approval to earn points.",
    });
  };

  const handleEventSignup = async (eventId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      toast.error("You must be logged in to register for events");
      return;
    }

    if (registeredEvents.includes(eventId)) {
      toast.info("You're already registered for this event");
      return;
    }

    const { error } = await supabase
      .from("event_registrations")
      .insert({
        event_id: eventId,
        user_id: user.id,
      });

    if (error) {
      console.error("Error registering for event:", error);
      toast.error("Failed to register for event");
      return;
    }

    setRegisteredEvents([...registeredEvents, eventId]);
    toast.success("Successfully registered for the event!");
  };

  const handleEventWithdrawal = async (eventId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      toast.error("You must be logged in to withdraw from events");
      return;
    }

    const { error } = await supabase
      .from("event_registrations")
      .delete()
      .eq("event_id", eventId)
      .eq("user_id", user.id);

    if (error) {
      console.error("Error withdrawing from event:", error);
      toast.error("Failed to withdraw from event");
      return;
    }

    setRegisteredEvents(registeredEvents.filter(id => id !== eventId));
    toast.success("Successfully withdrawn from the event");
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    localStorage.clear();
    navigate("/");
    toast.info("Logged out successfully");
  };

  const approvedItems = loggedItems.filter(i => i.status === "approved").length;
  const pendingItems = loggedItems.filter(i => i.status === "pending").length;

  const getCurrentBadge = (points: number): BadgeTier => {
    return badgeTiers.find(tier => 
      points >= tier.minPoints && (tier.maxPoints === null || points <= tier.maxPoints)
    ) || badgeTiers[0];
  };

  const getNextBadge = (currentBadge: BadgeTier): BadgeTier | null => {
    const currentIndex = badgeTiers.indexOf(currentBadge);
    return currentIndex < badgeTiers.length - 1 ? badgeTiers[currentIndex + 1] : null;
  };

  const currentBadge = getCurrentBadge(totalPoints);
  const nextBadge = getNextBadge(currentBadge);
  const progressToNext = nextBadge 
    ? ((totalPoints - currentBadge.minPoints) / (nextBadge.minPoints - currentBadge.minPoints)) * 100
    : 100;

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-muted to-background">
      <header className="border-b bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Leaf className="w-6 h-6 text-primary" />
            <h1 className="text-xl font-bold">Green Hour Foundation</h1>
          </div>
          <Button variant="ghost" size="sm" onClick={handleLogout}>
            <LogOut className="w-4 h-4 mr-2" />
            Logout
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="mb-8">
          <h2 className="text-3xl font-bold mb-2">Welcome back, {userName}!</h2>
          <div className="flex items-center gap-2 flex-wrap">
            {userOrganization ? (
              <Badge variant="default" className="text-sm px-3 py-1">
                <Users className="w-3 h-3 mr-1" />
                {userOrganization}
              </Badge>
            ) : (
              <Badge variant="outline" className="text-sm px-3 py-1">
                <Users className="w-3 h-3 mr-1" />
                No Organization
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground mt-2">Track your impact and log your collections</p>
        </div>

        <Card className="shadow-lg mb-6 overflow-hidden">
          <div className="relative bg-gradient-to-r from-primary/10 via-primary/5 to-background p-6">
            <div className="flex items-center gap-6">
              <div className={`w-20 h-20 rounded-full ${currentBadge.bgColor} flex items-center justify-center ring-4 ring-white shadow-lg`}>
                <currentBadge.icon className={`w-10 h-10 ${currentBadge.color}`} />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="text-2xl font-bold">{currentBadge.name}</h3>
                  <Badge variant="secondary" className="text-xs">
                    {totalPoints} points
                  </Badge>
                </div>
                {nextBadge ? (
                  <>
                    <p className="text-sm text-muted-foreground mb-2">
                      {nextBadge.minPoints - totalPoints} points to {nextBadge.name}
                    </p>
                    <div className="flex items-center gap-3">
                      <Progress value={progressToNext} className="flex-1 h-2" />
                      <span className="text-xs font-medium text-muted-foreground">
                        {Math.round(progressToNext)}%
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-primary font-semibold">
                    🎉 Maximum rank achieved! You're a legend!
                  </p>
                )}
              </div>
            </div>
          </div>
        </Card>

        <div className="grid md:grid-cols-3 gap-6 mb-8">
          <Card className="shadow-md hover:shadow-lg transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Total Points</CardTitle>
              <Award className="w-4 h-4 text-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-primary">{totalPoints}</div>
              <p className="text-xs text-muted-foreground mt-1">From approved items</p>
            </CardContent>
          </Card>

          <Card className="shadow-md hover:shadow-lg transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Items Collected</CardTitle>
              <Recycle className="w-4 h-4 text-secondary" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-secondary">{approvedItems}</div>
              <p className="text-xs text-muted-foreground mt-1">Approved by admin</p>
            </CardContent>
          </Card>

          <Card className="shadow-md hover:shadow-lg transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Pending Review</CardTitle>
              <Clock className="w-4 h-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{pendingItems}</div>
              <p className="text-xs text-muted-foreground mt-1">Awaiting approval</p>
              <Progress value={approvedItems > 0 ? (approvedItems / (approvedItems + pendingItems)) * 100 : 0} className="mt-2" />
            </CardContent>
          </Card>
        </div>

        <div className="mb-8">
          <Leaderboard 
            entries={leaderboard}
            organization={userOrganization}
            currentUserName={userName}
            showEmpty={true}
          />
        </div>

        <Card className="shadow-lg mb-8">
          <CardHeader>
            <div className="flex justify-between items-center">
              <div className="flex-1">
                <CardTitle className="text-xl">Log Your Collection</CardTitle>
                <CardDescription>
                  {selectedItems.length > 0 
                    ? `${selectedItems.length} item(s) selected` 
                    : "Select items you've collected today"}
                </CardDescription>
                {registeredEvents.length > 0 && (
                  <div className="mt-4">
                    <label className="text-sm font-medium mb-2 block">Link to Event (Optional)</label>
                    <Select value={selectedEventId || "none"} onValueChange={(value) => setSelectedEventId(value === "none" ? null : value)}>
                      <SelectTrigger className="w-full max-w-md">
                        <SelectValue placeholder="Select an event" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No event (General collection)</SelectItem>
                        {events.filter(e => registeredEvents.includes(e.id) && e.status === "active").map(event => (
                          <SelectItem key={event.id} value={event.id}>
                            {event.title} - {new Date(event.date).toLocaleDateString()}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
              {selectedItems.length > 0 && (
                <div className="flex gap-2">
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => setSelectedItems([])}
                  >
                    Clear
                  </Button>
                  <Button 
                    size="sm"
                    onClick={handleLogSelectedItems}
                  >
                    Log {selectedItems.length} Item(s)
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {trashCategories.map((item) => {
                const isSelected = selectedItems.includes(item.id);
                const quantity = itemQuantities[item.id] || 1;
                return (
                  <div key={item.id} className="relative max-w-[160px] mx-auto w-full">
                    <div
                      className={`w-full h-auto p-3 flex flex-col items-center gap-2.5 transition-all duration-300 relative group rounded-xl cursor-pointer ${
                        isSelected 
                          ? "border-2 border-primary bg-gradient-to-br from-primary via-primary to-primary/90 text-primary-foreground shadow-2xl shadow-primary/30 scale-[1.02]" 
                          : "border-2 border-border/50 hover:border-primary/60 hover:shadow-xl hover:shadow-primary/10 hover:-translate-y-1 bg-card backdrop-blur-sm"
                      }`}
                      onClick={() => !isSelected && handleToggleItem(item.id)}
                    >
                      <div className="absolute top-2 right-2 flex gap-1 z-10">
                        {!isSelected ? (
                          <Button
                            size="icon"
                            variant="secondary"
                            className="h-7 w-7 rounded-full shadow-lg hover:shadow-xl transition-all duration-200 hover:scale-110 bg-primary/10 hover:bg-primary/20 border border-primary/20"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleItem(item.id);
                            }}
                          >
                            <Plus className="w-3.5 h-3.5 text-primary" />
                          </Button>
                        ) : (
                          <Button
                            size="icon"
                            variant="secondary"
                            className="h-7 w-7 rounded-full shadow-lg hover:shadow-xl transition-all duration-200 hover:scale-110 bg-white text-primary hover:bg-white/95"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleItem(item.id);
                            }}
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                      <div className={`relative w-20 h-20 rounded-xl overflow-hidden transition-all duration-500 ${
                        isSelected 
                          ? "bg-gradient-to-br from-white/30 via-white/20 to-white/10 shadow-[0_0_20px_rgba(255,255,255,0.3)] ring-2 ring-white/40 ring-offset-1 ring-offset-primary/50" 
                          : "bg-gradient-to-br from-primary/5 via-muted/60 to-muted/40 group-hover:from-primary/15 group-hover:via-primary/10 group-hover:to-muted/50 shadow-lg group-hover:shadow-xl group-hover:shadow-primary/20"
                      }`}>
                        <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-white/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                        <img 
                          src={item.image} 
                          alt={item.name}
                          className={`relative w-full h-full object-contain p-2.5 transition-all duration-500 ${
                            isSelected 
                              ? "scale-105 drop-shadow-[0_0_12px_rgba(255,255,255,0.8)] brightness-110" 
                              : "group-hover:scale-110 group-hover:drop-shadow-xl"
                          }`}
                        />
                        {isSelected && (
                          <div className="absolute inset-0 bg-gradient-radial from-white/20 via-transparent to-transparent animate-pulse" />
                        )}
                      </div>
                      <div className="text-center space-y-0.5">
                        <p className={`font-semibold text-sm transition-colors ${isSelected ? "text-white" : "text-foreground group-hover:text-primary"}`}>{item.name}</p>
                        <p className={`text-xs font-bold transition-all ${isSelected ? "text-white/95 text-sm" : "text-accent"}`}>
                          +{item.points} points {isSelected && quantity > 1 ? `× ${quantity}` : ''}
                        </p>
                      </div>
                    </div>
                    
                    {isSelected && (
                      <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 bg-background border-2 border-primary/20 rounded-full shadow-xl shadow-primary/20 px-2 py-1.5 backdrop-blur-sm">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 rounded-full hover:bg-primary/10 transition-colors"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleQuantityChange(item.id, -1);
                          }}
                        >
                          <Minus className="w-3.5 h-3.5 text-primary" />
                        </Button>
                        <span className="text-sm font-bold min-w-[2.5ch] text-center text-primary">{quantity}</span>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 rounded-full hover:bg-primary/10 transition-colors"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleQuantityChange(item.id, 1);
                          }}
                        >
                          <Plus className="w-3.5 h-3.5 text-primary" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-lg mb-8">
          <CardHeader>
            <CardTitle className="text-xl">My Submissions</CardTitle>
            <CardDescription>Track your logged items and their approval status</CardDescription>
          </CardHeader>
          <CardContent>
            {loggedItems.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No items logged yet. Start collecting!</p>
            ) : (
              <div className="max-h-[400px] overflow-y-auto space-y-3">
                {loggedItems.map((logged) => (
                  <div key={logged.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-medium">{logged.item}</p>
                        <span className="text-xs text-muted-foreground">
                          {new Date(logged.submittedAt).toLocaleDateString('en-US', { 
                            month: 'short', 
                            day: 'numeric',
                            year: 'numeric'
                          })} • {new Date(logged.submittedAt).toLocaleTimeString('en-US', {
                            hour: 'numeric',
                            minute: '2-digit',
                            hour12: true
                          })}
                        </span>
                      </div>
                      {logged.eventName && (
                        <p className="text-sm text-primary font-medium mt-0.5">
                          🎯 {logged.eventName}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{logged.points} pts</span>
                      <Badge variant={
                        logged.status === "approved" ? "default" :
                        logged.status === "pending" ? "secondary" : "destructive"
                      }>
                        {logged.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-lg mb-8">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-secondary" />
              <CardTitle className="text-xl">Upcoming Events</CardTitle>
            </div>
            <CardDescription>Register for upcoming cleanup events and activities</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {events.filter(e => e.status === "active").length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">No upcoming events at the moment.</p>
              ) : (
                events.filter(e => e.status === "active").map((event) => {
                  const isRegistered = registeredEvents.includes(event.id);
                  const eventDate = new Date(event.date).toISOString().split('T')[0];
                  const today = new Date().toISOString().split('T')[0];
                  const isToday = eventDate === today;
                  
                  return (
                    <div key={event.id} className="p-4 border rounded-lg hover:bg-muted/50 transition-colors">
                      <div className="flex justify-between items-start gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <h4 className="font-semibold">{event.title}</h4>
                            {isToday && (
                              <Badge variant="default" className="text-xs">Today</Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            📅 {new Date(event.date).toLocaleDateString()} - {new Date(event.endDate).toLocaleDateString()} • ⏰ {event.time}
                          </p>
                          <p className="text-sm mt-2">{event.description}</p>
                          <p className="text-xs text-muted-foreground mt-1">📍 {event.location}</p>
                        </div>
                        <Button
                          size="sm"
                          variant={isRegistered ? "outline" : "default"}
                          onClick={() => isRegistered ? handleEventWithdrawal(event.id) : handleEventSignup(event.id)}
                          className="shrink-0"
                        >
                          {isRegistered ? (
                            <>
                              <Check className="w-4 h-4 mr-1" />
                              Withdraw
                            </>
                          ) : (
                            "Register"
                          )}
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>

        {events.filter(e => e.status === "completed" && registeredEvents.includes(e.id)).length > 0 && (
          <Card className="shadow-lg mb-8">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-accent" />
                <CardTitle className="text-xl">Completed Events</CardTitle>
              </div>
              <CardDescription>Your past event participation</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {events.filter(e => e.status === "completed" && registeredEvents.includes(e.id)).map((event) => (
                  <div key={event.id} className="p-4 border rounded-lg bg-muted/30">
                    <div className="flex justify-between items-start gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold">{event.title}</h4>
                          <Badge variant="secondary">Completed</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">
                          📅 {new Date(event.date).toLocaleDateString()} - {new Date(event.endDate).toLocaleDateString()} • ⏰ {event.time}
                        </p>
                        <p className="text-sm mt-2">{event.description}</p>
                        <p className="text-xs text-muted-foreground mt-1">📍 {event.location}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <Dialog open={showPhotoDialog} onOpenChange={setShowPhotoDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Take a Photo</DialogTitle>
              <DialogDescription>
                Please take a photo of your collected items before logging
              </DialogDescription>
            </DialogHeader>
            {isLoggingItems && (
              <div className="space-y-2 animate-fade-in">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Logging items...</span>
                  <span className="font-medium">{loggingProgress}%</span>
                </div>
                <Progress value={loggingProgress} className="h-2" />
              </div>
            )}
            <div className="space-y-4">
              {capturedPhoto ? (
                <div className="space-y-4">
                  <img 
                    src={capturedPhoto} 
                    alt="Captured trash" 
                    className="w-full h-64 object-cover rounded-lg border"
                  />
                  <Button
                    variant="outline"
                    onClick={() => setCapturedPhoto(null)}
                    className="w-full"
                  >
                    Retake Photo
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="border-2 border-dashed rounded-lg p-8 text-center">
                    <Camera className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground mb-4">
                      Click below to take a photo using your camera
                    </p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleCapturePhoto}
                      className="hidden"
                    />
                    <Button
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full"
                    >
                      <Camera className="w-4 h-4 mr-2" />
                      Take Photo
                    </Button>
                  </div>
                </div>
              )}
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowPhotoDialog(false);
                    setCapturedPhoto(null);
                  }}
                  disabled={isLoggingItems}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleConfirmLog}
                  disabled={!capturedPhoto || isLoggingItems}
                  className="flex-1 relative overflow-hidden group"
                >
                  {isLoggingItems ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin mr-2" />
                      Logging...
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 mr-2 group-hover:scale-110 transition-transform" />
                      Confirm & Log Items
                    </>
                  )}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
};

export default Dashboard;