import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Trophy, Crown, Building2 } from "lucide-react";

interface OrgLeaderboardEntry {
  organizationId: string;
  organizationName: string;
  totalPoints: number;
  volunteerCount: number;
  rank: number;
}

interface OrganizationLeaderboardProps {
  entries: OrgLeaderboardEntry[];
  showEmpty?: boolean;
}

export const OrganizationLeaderboard = ({ entries, showEmpty = true }: OrganizationLeaderboardProps) => {
  if (entries.length === 0) {
    if (!showEmpty) return null;
    return (
      <Card className="shadow-lg">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-primary" />
            <CardTitle className="text-xl">Organization Leaderboard</CardTitle>
          </div>
          <CardDescription>Comparison of all organizations</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Building2 className="w-12 h-12 text-muted-foreground mb-3" />
            <p className="text-sm text-muted-foreground">
              No organizations with approved submissions yet.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const totalPoints = entries.reduce((sum, entry) => sum + entry.totalPoints, 0);
  const totalVolunteers = entries.reduce((sum, entry) => sum + entry.volunteerCount, 0);

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-primary" />
            <CardTitle className="text-xl">Organization Leaderboard</CardTitle>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-primary">{totalPoints}</div>
            <p className="text-xs text-muted-foreground">Total Points</p>
          </div>
        </div>
        <CardDescription>
          {entries.length} organization{entries.length !== 1 ? 's' : ''} • {totalVolunteers} volunteer{totalVolunteers !== 1 ? 's' : ''}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {entries.map((entry) => (
            <div
              key={entry.organizationId}
              className="flex items-center gap-4 p-3 rounded-lg bg-muted/30 transition-colors"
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
                  <p className="font-semibold">{entry.organizationName}</p>
                  {entry.rank <= 3 && (
                    <Badge variant="secondary" className="text-xs">
                      Top {entry.rank}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {entry.volunteerCount} volunteer{entry.volunteerCount !== 1 ? 's' : ''}
                </p>
              </div>
              <div className="text-right">
                <div className="text-xl font-bold text-primary">
                  {entry.totalPoints}
                </div>
                <p className="text-xs text-muted-foreground">points</p>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};
