"""Initial database seed for default settings and the 15 debugging levels."""

from datetime import datetime, timedelta, timezone
from typing import Any

from backend.config import get_settings
from backend.models.domain import DEFAULT_RULES
from backend.utils.security import hash_password


def build_default_questions() -> list[dict[str, Any]]:
    """Return the 15 official debugging challenges across Easy, Medium, and Hard."""
    return [
        {
            "level_number": 1,
            "title": "Off-By-One Array Sum",
            "difficulty": "Easy",
            "points": 100,
            "time_limit_minutes": 10,
            "description": "The given program reads N integers and computes their total sum. An indexing bug skips the first element and causes an out-of-bounds read at the end.",
            "instructions": "Fix the loop boundary so every element from index 0 to N - 1 is included without exceeding the array bounds.",
            "sample_input": "5\n10 20 30 40 50",
            "sample_output": "150",
            "hint": "Check the starting index and upper bound condition of the for-loop.",
            "buggy_code": {
                "python": "n = int(input())\narr = list(map(int, input().split()))\ntotal = 0\nfor i in range(1, n + 1):\n    total += arr[i]\nprint(total)",
                "c": "#include <stdio.h>\nint main() {\n    int n, total = 0; scanf(\"%d\", &n);\n    int arr[1000]; for (int i = 0; i < n; i++) scanf(\"%d\", &arr[i]);\n    for (int i = 1; i <= n; i++) total += arr[i];\n    printf(\"%d\\n\", total);\n    return 0;\n}",
                "cpp": "#include <iostream>\n#include <vector>\nusing namespace std;\nint main() {\n    int n; cin >> n; vector<int> arr(n);\n    for (int i = 0; i < n; i++) cin >> arr[i];\n    int total = 0;\n    for (int i = 1; i <= n; i++) total += arr[i];\n    cout << total << \"\\n\";\n    return 0;\n}",
                "java": "import java.util.*;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt(); int[] arr = new int[n];\n        for (int i = 0; i < n; i++) arr[i] = sc.nextInt();\n        int total = 0;\n        for (int i = 1; i <= n; i++) total += arr[i];\n        System.out.println(total);\n    }\n}",
            },
            "hidden_test_cases": [
                {"input": "1\n42", "expected_output": "42"},
                {"input": "4\n-5 10 -3 8", "expected_output": "10"},
                {"input": "6\n0 0 0 0 0 0", "expected_output": "0"},
            ],
        },
        {
            "level_number": 2,
            "title": "Broken Palindrome Detector",
            "difficulty": "Easy",
            "points": 100,
            "time_limit_minutes": 10,
            "description": "Print YES if a lowercase string is a palindrome and NO otherwise. A pointer update bug causes incorrect traversal.",
            "instructions": "Move left forward and right backward on each iteration.",
            "sample_input": "racecar",
            "sample_output": "YES",
            "hint": "Inspect how the right pointer changes inside the while loop.",
            "buggy_code": {
                "python": "s = input().strip()\nl, r = 0, len(s) - 1\nok = True\nwhile l < r:\n    if s[l] != s[r]:\n        ok = False\n        break\n    l += 1\n    r += 1\nprint('YES' if ok else 'NO')",
                "c": "#include <stdio.h>\n#include <string.h>\nint main(){ char s[1005]; scanf(\"%s\", s); int l=0, r=strlen(s)-1, ok=1; while(l<r){ if(s[l]!=s[r]){ok=0;break;} l++; r++; } printf(\"%s\\n\", ok?\"YES\":\"NO\"); return 0; }",
                "cpp": "#include <iostream>\n#include <string>\nusing namespace std;\nint main(){ string s; cin>>s; int l=0, r=(int)s.size()-1; bool ok=true; while(l<r){ if(s[l]!=s[r]){ok=false;break;} l++; r++; } cout<<(ok?\"YES\":\"NO\")<<\"\\n\"; return 0; }",
                "java": "import java.util.*;\npublic class Main{ public static void main(String[] args){ Scanner sc=new Scanner(System.in); String s=sc.next(); int l=0, r=s.length()-1; boolean ok=true; while(l<r){ if(s.charAt(l)!=s.charAt(r)){ok=false;break;} l++; r++; } System.out.println(ok?\"YES\":\"NO\"); } }",
            },
            "hidden_test_cases": [
                {"input": "level", "expected_output": "YES"},
                {"input": "innovi", "expected_output": "NO"},
                {"input": "a", "expected_output": "YES"},
            ],
        },
        {
            "level_number": 3,
            "title": "Factorial Zero Trap",
            "difficulty": "Easy",
            "points": 100,
            "time_limit_minutes": 12,
            "description": "Compute N! for 0 <= N <= 12. The accumulator starts at 0, causing every result to become 0.",
            "instructions": "Fix the multiplicative identity initialization so 0! evaluates to 1.",
            "sample_input": "5",
            "sample_output": "120",
            "hint": "Initialize the product accumulator to 1 instead of 0.",
            "buggy_code": {
                "python": "n = int(input())\nres = 0\nfor i in range(1, n + 1):\n    res *= i\nprint(res)",
                "c": "#include <stdio.h>\nint main(){ int n; scanf(\"%d\",&n); long long res=0; for(int i=1;i<=n;i++) res*=i; printf(\"%lld\\n\",res); return 0; }",
                "cpp": "#include <iostream>\nusing namespace std;\nint main(){ int n; cin>>n; long long res=0; for(int i=1;i<=n;i++) res*=i; cout<<res<<\"\\n\"; return 0; }",
                "java": "import java.util.*;\npublic class Main{ public static void main(String[] args){ Scanner sc=new Scanner(System.in); int n=sc.nextInt(); long res=0; for(int i=1;i<=n;i++) res*=i; System.out.println(res); } }",
            },
            "hidden_test_cases": [
                {"input": "0", "expected_output": "1"},
                {"input": "1", "expected_output": "1"},
                {"input": "10", "expected_output": "3628800"},
            ],
        },
        {
            "level_number": 4,
            "title": "Maximum Negative Array Bug",
            "difficulty": "Easy",
            "points": 100,
            "time_limit_minutes": 12,
            "description": "Find the maximum integer in an array. Fails when all elements are negative because the tracker starts at 0.",
            "instructions": "Initialize the maximum variable to the first array element.",
            "sample_input": "4\n-12 -5 -99 -3",
            "sample_output": "-3",
            "hint": "Avoid initializing max to 0 when negative numbers are valid inputs.",
            "buggy_code": {
                "python": "n = int(input())\narr = list(map(int, input().split()))\nmx = 0\nfor x in arr:\n    if x > mx:\n        mx = x\nprint(mx)",
                "c": "#include <stdio.h>\nint main(){ int n; scanf(\"%d\",&n); int a[1000]; for(int i=0;i<n;i++) scanf(\"%d\",&a[i]); int mx=0; for(int i=0;i<n;i++) if(a[i]>mx) mx=a[i]; printf(\"%d\\n\",mx); return 0; }",
                "cpp": "#include <iostream>\n#include <vector>\nusing namespace std;\nint main(){ int n; cin>>n; vector<int> a(n); for(int i=0;i<n;i++) cin>>a[i]; int mx=0; for(int x:a) if(x>mx) mx=x; cout<<mx<<\"\\n\"; return 0; }",
                "java": "import java.util.*;\npublic class Main{ public static void main(String[] args){ Scanner sc=new Scanner(System.in); int n=sc.nextInt(); int[] a=new int[n]; for(int i=0;i<n;i++) a[i]=sc.nextInt(); int mx=0; for(int x:a) if(x>mx) mx=x; System.out.println(mx); } }",
            },
            "hidden_test_cases": [
                {"input": "3\n-100 -50 -1", "expected_output": "-1"},
                {"input": "1\n-7", "expected_output": "-7"},
                {"input": "5\n4 9 2 15 1", "expected_output": "15"},
            ],
        },
        {
            "level_number": 5,
            "title": "Vowel Counter Case Mismatch",
            "difficulty": "Easy",
            "points": 100,
            "time_limit_minutes": 15,
            "description": "Count vowels (a, e, i, o, u) regardless of case. Uppercase vowels are currently missed.",
            "instructions": "Handle both uppercase and lowercase characters when counting vowels.",
            "sample_input": "INNOVI Arena",
            "sample_output": "6",
            "hint": "Normalize characters with lowercase conversion before checking.",
            "buggy_code": {
                "python": "s = input()\ncount = 0\nfor ch in s:\n    if ch in 'aeiou':\n        count += 1\nprint(count)",
                "c": "#include <stdio.h>\nint main(){ char s[1005]; fgets(s,sizeof(s),stdin); int cnt=0; for(int i=0;s[i];i++){ char c=s[i]; if(c=='a'||c=='e'||c=='i'||c=='o'||c=='u') cnt++; } printf(\"%d\\n\",cnt); return 0; }",
                "cpp": "#include <iostream>\n#include <string>\nusing namespace std;\nint main(){ string s; getline(cin,s); int cnt=0; for(char c:s) if(c=='a'||c=='e'||c=='i'||c=='o'||c=='u') cnt++; cout<<cnt<<\"\\n\"; return 0; }",
                "java": "import java.util.*;\npublic class Main{ public static void main(String[] args){ Scanner sc=new Scanner(System.in); String s=sc.nextLine(); int cnt=0; for(char c:s.toCharArray()) if(c=='a'||c=='e'||c=='i'||c=='o'||c=='u') cnt++; System.out.println(cnt); } }",
            },
            "hidden_test_cases": [
                {"input": "AEIOUaeiou", "expected_output": "10"},
                {"input": "Rhythm", "expected_output": "0"},
                {"input": "Debug The Code", "expected_output": "5"},
            ],
        },
    ]


def build_remaining_questions() -> list[dict[str, Any]]:
    """Return Medium (6-10) and Hard (11-15) challenges."""
    specs = [
        (6, "Binary Search Infinite Loop", "Medium", 200, 15,
         "Find the 0-based index of target in a sorted array or -1 if missing.",
         "Update l = mid + 1 and r = mid - 1 when arr[mid] != target.",
         "5\n2 4 6 8 10\n8", "3",
         "Leaving l = mid or r = mid can trap the loop infinitely.",
         "n = int(input())\narr = list(map(int, input().split()))\nt = int(input())\nl, r, ans = 0, n - 1, -1\nwhile l <= r:\n    mid = (l + r) // 2\n    if arr[mid] == t:\n        ans = mid\n        break\n    elif arr[mid] < t:\n        l = mid\n    else:\n        r = mid\nprint(ans)",
         [{"input": "4\n1 3 5 7\n9", "expected_output": "-1"}, {"input": "1\n5\n5", "expected_output": "0"}]),
        (7, "Two Sum Duplicate Index Bug", "Medium", 200, 18,
         "Print two distinct indices i < j such that nums[i] + nums[j] == target.",
         "Start inner loop at i + 1 so an element is never paired with itself.",
         "4\n3 2 4 8\n6", "1 2",
         "Check the starting index of the nested loop.",
         "n = int(input())\nnums = list(map(int, input().split()))\ntarget = int(input())\nfor i in range(n):\n    for j in range(i, n):\n        if nums[i] + nums[j] == target:\n            print(i, j)\n            raise SystemExit",
         [{"input": "3\n5 5 10\n10", "expected_output": "0 1"}]),
        (8, "Balanced Parentheses Stack Trap", "Medium", 200, 18,
         "Print VALID if bracket string (), {}, [] is balanced, else INVALID.",
         "Check stack emptiness before popping and after finishing the loop.",
         "({[]})", "VALID",
         "Test inputs like '((' and ')('.",
         "s = input().strip()\npairs = {')':'(', '}':'{', ']':'['}\nst = []\nok = True\nfor ch in s:\n    if ch in '({[':\n        st.append(ch)\n    else:\n        if st[-1] != pairs[ch]:\n            ok = False\n            break\n        st.pop()\nprint('VALID' if ok else 'INVALID')",
         [{"input": "(((", "expected_output": "INVALID"}, {"input": "][", "expected_output": "INVALID"}]),
        (9, "Sliding Window Subarray Max Sum", "Medium", 200, 20,
         "Find the maximum sum of any contiguous subarray of size K.",
         "Subtract arr[i - k] when sliding the window forward.",
         "6 3\n2 1 5 1 3 2", "9",
         "Check the index of the element leaving the window.",
         "n, k = map(int, input().split())\narr = list(map(int, input().split()))\nwin = sum(arr[:k])\nmx = win\nfor i in range(k, n):\n    win += arr[i] - arr[i - k + 1]\n    mx = max(mx, win)\nprint(mx)",
         [{"input": "4 2\n10 20 30 40", "expected_output": "70"}]),
        (10, "Merge Intervals Sorting Defect", "Medium", 200, 20,
         "Merge all overlapping intervals and print the final merged count.",
         "Sort intervals by start time and update end using max(last_end, cur_end).",
         "4\n1 3\n8 10\n2 6\n15 18", "3",
         "Intervals may arrive unsorted and nested.",
         "n = int(input())\nintervals = [list(map(int, input().split())) for _ in range(n)]\nmerged = [intervals[0]]\nfor s, e in intervals[1:]:\n    if s <= merged[-1][1]:\n        merged[-1][1] = e\n    else:\n        merged.append([s, e])\nprint(len(merged))",
         [{"input": "3\n1 10\n2 3\n4 5", "expected_output": "1"}]),
        (11, "BFS Shortest Path Visited Timing", "Hard", 300, 25,
         "Find shortest unweighted path distance from node 0 to node N-1, or -1.",
         "Mark neighbor visited immediately when enqueuing into the queue.",
         "4 4\n0 1\n0 2\n1 3\n2 3", "2",
         "Marking visited on pop allows duplicate queue entries.",
         "from collections import deque\nn, m = map(int, input().split())\ng = [[] for _ in range(n)]\nfor _ in range(m):\n    u, v = map(int, input().split())\n    g[u].append(v)\n    g[v].append(u)\ndist = [-1]*n\nvis = [False]*n\nq = deque([0])\ndist[0] = 0\nwhile q:\n    u = q.popleft()\n    vis[u] = True\n    for nxt in g[u]:\n        if not vis[nxt]:\n            dist[nxt] = dist[u] + 1\n            q.append(nxt)\nprint(dist[n - 1])",
         [{"input": "3 1\n0 1", "expected_output": "-1"}]),
        (12, "Coin Change DP Overwrite Bug", "Hard", 300, 25,
         "Find minimum coins needed to sum to S, or -1 if impossible.",
         "Initialize DP array to S + 1, set dp[0] = 0, and return -1 if dp[S] > S.",
         "3 11\n1 2 5", "3",
         "Initializing dp entries to 0 defeats min().",
         "n, s = map(int, input().split())\ncoins = list(map(int, input().split()))\ndp = [0] * (s + 1)\nfor i in range(1, s + 1):\n    for c in coins:\n        if i >= c:\n            dp[i] = min(dp[i], dp[i - c] + 1)\nprint(dp[s])",
         [{"input": "1 3\n2", "expected_output": "-1"}]),
        (13, "Kadane Negative Reset Failure", "Hard", 300, 25,
         "Compute maximum contiguous subarray sum including all-negative arrays.",
         "Use cur = max(x, cur + x) and best = max(best, cur) initialized from arr[0].",
         "4\n-8 -3 -6 -2", "-2",
         "Resetting cur to 0 before updating best fails when all numbers are negative.",
         "n = int(input())\narr = list(map(int, input().split()))\nbest = 0\ncur = 0\nfor x in arr:\n    cur += x\n    if cur < 0:\n        cur = 0\n    best = max(best, cur)\nprint(best)",
         [{"input": "5\n-2 1 -3 4 -1", "expected_output": "4"}]),
        (14, "Cycle Detection Union-Find Bug", "Hard", 300, 30,
         "Detect whether an undirected graph contains a cycle using Union-Find.",
         "Union the roots ru and rv (parent[ru] = rv) rather than raw vertices u and v.",
         "3 3\n0 1\n1 2\n2 0", "CYCLE",
         "Check which indices are assigned in parent[...] = ....",
         "n, m = map(int, input().split())\nparent = list(range(n))\ndef find(x):\n    while parent[x] != x:\n        x = parent[x]\n    return x\ncycle = False\nfor _ in range(m):\n    u, v = map(int, input().split())\n    ru, rv = find(u), find(v)\n    if ru == rv:\n        cycle = True\n    parent[u] = v\nprint('CYCLE' if cycle else 'NO_CYCLE')",
         [{"input": "4 3\n0 1\n1 2\n2 3", "expected_output": "NO_CYCLE"}]),
        (15, "Dijkstra Priority Queue Stale State", "Hard", 300, 30,
         "Compute shortest weighted path from node 0 to node N-1 or -1.",
         "Skip stale heap items (if d > dist[u]: continue) and relax when dist[u] + w < dist[v].",
         "4 5\n0 1 4\n0 2 1\n2 1 2\n1 3 1\n2 3 5", "4",
         "Check the relaxation inequality sign.",
         "import heapq\nn, m = map(int, input().split())\ng = [[] for _ in range(n)]\nfor _ in range(m):\n    u, v, w = map(int, input().split())\n    g[u].append((v, w))\ndist = [10**18] * n\ndist[0] = 0\npq = [(0, 0)]\nwhile pq:\n    d, u = heapq.heappop(pq)\n    for v, w in g[u]:\n        if dist[u] + w > dist[v]:\n            dist[v] = dist[u] + w\n            heapq.heappush(pq, (dist[v], v))\nprint(dist[n - 1] if dist[n - 1] < 10**18 else -1)",
         [{"input": "2 0", "expected_output": "-1"}]),
    ]

    questions = []
    for num, title, diff, pts, tlim, desc, instr, sin, sout, hint, py_code, hidden in specs:
        questions.append(
            {
                "level_number": num,
                "title": title,
                "difficulty": diff,
                "points": pts,
                "time_limit_minutes": tlim,
                "description": desc,
                "instructions": instr,
                "sample_input": sin,
                "sample_output": sout,
                "hint": hint,
                "buggy_code": {
                    "python": py_code,
                    "c": f"// {title} — C starter\n#include <stdio.h>\nint main() {{ return 0; }}\n",
                    "cpp": f"// {title} — C++ starter\n#include <iostream>\nusing namespace std;\nint main() {{ return 0; }}\n",
                    "java": f"// {title} — Java starter\nimport java.util.*;\npublic class Main {{ public static void main(String[] args) {{}} }}\n",
                },
                "hidden_test_cases": hidden,
            }
        )
    return questions


async def ensure_seed_data(db: Any) -> None:
    """Seed competition settings and 15 default levels/questions if collections are empty."""
    now = datetime.now(timezone.utc)
    if await db.competition_settings.count_documents({}) == 0:
        await db.competition_settings.insert_one(
            {
                "key": "global",
                "status": "Live",
                "registrations_open": True,
                "start_date_time": now.isoformat(),
                "duration_minutes": 180,
                "end_timestamp": int((now + timedelta(hours=3)).timestamp() * 1000),
                "results_published": False,
                "rules": DEFAULT_RULES,
                "updated_at": now,
            }
        )

    if await db.questions.count_documents({}) == 0 and await db.levels.count_documents({}) == 0:
        all_questions = build_default_questions() + build_remaining_questions()
        for q_data in all_questions:
            lvl_num = q_data.pop("level_number")
            q_doc = {
                **q_data,
                "created_at": now,
                "updated_at": now,
            }
            res = await db.questions.insert_one(q_doc)
            await db.levels.insert_one(
                {
                    "level_number": lvl_num,
                    "question_id": res.inserted_id,
                    "title": q_data["title"],
                    "difficulty": q_data["difficulty"],
                    "points": q_data["points"],
                    "time_limit_minutes": q_data["time_limit_minutes"],
                    "is_active": True,
                    "admin_locked": False,
                    "created_at": now,
                    "updated_at": now,
                }
            )

    settings = get_settings()
    if (
        settings.INITIAL_ADMIN_EMAIL.strip()
        and settings.INITIAL_ADMIN_PASSWORD.strip()
        and await db.users.count_documents({"role": "admin"}) == 0
    ):
        admin_email = settings.INITIAL_ADMIN_EMAIL.strip().lower()
        if not await db.users.find_one({"email": admin_email}):
            await db.users.insert_one(
                {
                    "name": settings.INITIAL_ADMIN_NAME.strip() or "Administrator",
                    "email": admin_email,
                    "password_hash": hash_password(settings.INITIAL_ADMIN_PASSWORD),
                    "role": "admin",
                    "college": "INNOVI Institute of Technology",
                    "department": "Organizing Committee",
                    "contact": "",
                    "status": "active",
                    "created_at": now,
                    "updated_at": now,
                }
            )
