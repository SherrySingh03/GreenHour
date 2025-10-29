import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Trophy, Crown, Users } from "lucide-react";

interface LeaderboardEntry {
  userId: string;
  fullName: string;
  totalPoints: number;
  totalSubmissions: number;
  rank: number;
}

interface LeaderboardProps {
  entries: LeaderboardEntry[];
  organization: string;
  currentUserName?: string;
  showEmpty?: boolean;
}

export const Leaderboard = ({ entries, organization, currentUserName, showEmpty = true }: LeaderboardProps) => {
  console.log('Leaderboard render:', { organization, entriesCount: entries.length, entries });
  
  if (!organization) {
    if (!showEmpty) return null;
    return (
      <Card className="shadow-lg">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-primary" />
            <CardTitle className="text-xl">Organization Leaderboard</CardTitle>
          </div>
          <CardDescription>Join an organization to see the leaderboard</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Users className="w-12 h-12 text-muted-foreground mb-3" />
            <p className="text-sm text-muted-foreground">
              You need to be part of an organization to view the leaderboard.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (entries.length === 0) {
    if (!showEmpty) return null;
    return (
      <Card className="shadow-lg">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-primary" />
            <CardTitle className="text-xl">Organization Leaderboard</CardTitle>
          </div>
          <CardDescription>Top volunteers in {organization}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Trophy className="w-12 h-12 text-muted-foreground mb-3" />
            <p className="text-sm text-muted-foreground">
              No approved submissions yet. Be the first to contribute!
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const totalOrgPoints = entries.reduce((sum, entry) => sum + entry.totalPoints, 0);

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-primary" />
            <CardTitle className="text-xl">Organization Leaderboard</CardTitle>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-primary">{totalOrgPoints}</div>
            <p className="text-xs text-muted-foreground">Total Points</p>
          </div>
        </div>
        <CardDescription>All volunteers in {organization}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {entries.map((entry) => {
            const isCurrentUser = currentUserName && entry.fullName === currentUserName;
            return (
              <div
                key={entry.userId}
                className={`flex items-center gap-4 p-3 rounded-lg transition-colors ${
                  isCurrentUser ? 'bg-primary/10 border border-primary/20' : 'bg-muted/30'
                }`}
              >
                <div className="flex items-center justify-center w-8 h-8">
                  {entry.rank === 1 && <Crown className="w-6 h-6 text-yellow-500" />}
                  {entry.rank === 2 && <Trophy className="w-5 h-5 text-gray-400" />}
                  {entry.rank === 3 && <Trophy className="w-5 h-5 text-orange-600" />}
                  {entry.rank > 3 && (
                    <span className="text-lg font-bold text-muted-foreground">
                      #{entry.rank}
                    </span>
                  )}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <p className={`font-semibold ${isCurrentUser ? 'text-primary' : ''}`}>
                      {entry.fullName}
                    </p>
                    {isCurrentUser && (
                      <Badge variant="secondary" className="text-xs">You</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {entry.totalSubmissions} collection{entry.totalSubmissions !== 1 ? 's' : ''}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-xl font-bold text-primary">
                    {entry.totalPoints}
                  </div>
                  <p className="text-xs text-muted-foreground">points</p>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
};
