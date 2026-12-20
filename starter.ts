export const STARTER_ID = 'e0f10efe-b92b-4a21-8404-2fb7bf6690c0';
export const A_ID = 'c9d3ba23-6f41-4c36-bf85-ea4bd0a92801';
export const B_ID = 'c9d3ba23-6f41-4c36-bf85-ea4bd0a92802';
export const starter = [
  {
    id: A_ID,
    code: 'A',
    title: 'Departure Slot Lookup',
    topic: 'Sorting & Searching',
    difficulty: 'Easy-Medium',
    ioMode: 'standard',
    inputName: 'testdata.in',
    headers: ['stdio.h', 'stdbool.h'],
    forbidden: ['qsort', 'bsearch'],
    statement:
      '## Departure Slot Lookup\n\nAn airport has N departure slots with integer identifiers. For each requested identifier, report whether it exists. You may sort and binary search manually; qsort and bsearch are prohibited.\n\n### Input\nThe first line contains N Q (1 ≤ N, Q ≤ 1000). The next line contains N integers. The final line contains Q query integers. All identifiers are between -1000000 and 1000000.\n\n### Output\nFor each query, print YES if the identifier exists, or NO otherwise, on its own line.\n\n### Sample input\n```text\n5 4\n9 3 7 3 12\n3 10 12 1\n```\n### Sample output\n```text\nYES\nNO\nYES\nNO\n```',
    referenceCode:
      '#include <stdio.h>\n#include <stdbool.h>\nint main(void){int n,q,a[1000]; if(scanf("%d%d",&n,&q)!=2)return 1; for(int i=0;i<n;i++)scanf("%d",&a[i]); for(int i=1;i<n;i++){int x=a[i],j=i-1;while(j>=0&&a[j]>x){a[j+1]=a[j];j--;}a[j+1]=x;}while(q--){int x,l=0,r=n-1;bool found=false;scanf("%d",&x);while(l<=r){int m=l+(r-l)/2;if(a[m]==x){found=true;break;}if(a[m]<x)l=m+1;else r=m-1;}puts(found?"YES":"NO");}return 0;}',
    tests: [
      ['Sample 1', '5 4\n9 3 7 3 12\n3 10 12 1\n', 'YES\nNO\nYES\nNO\n'],
      ['Single slot', '1 3\n0\n0 -1 1\n', 'YES\nNO\nNO\n'],
      ['Duplicates & negatives', '6 5\n-7 -7 2 9 0 3\n-7 0 5 9 -8\n', 'YES\nYES\nNO\nYES\nNO\n'],
      ['Reverse order', '5 4\n5 4 3 2 1\n1 5 6 3\n', 'YES\nYES\nNO\nYES\n'],
    ],
  },
  {
    id: B_ID,
    code: 'B',
    title: 'Daily Cargo Summary',
    topic: 'File I/O',
    difficulty: 'Easy-Medium',
    ioMode: 'file',
    inputName: 'testdata.in',
    headers: ['stdio.h'],
    forbidden: [],
    statement:
      '## Daily Cargo Summary\n\nRead daily cargo weights from the file **testdata.in** (not stdin). Print the total weight, smallest weight, and largest weight to standard output on a single line.\n\n### Input (testdata.in)\nFirst line: N (1 ≤ N ≤ 1000). Second line: N nonnegative weights, each at most 1000000.\n\n### Output (stdout)\nPrint three integers separated by one space: sum, minimum, maximum.\n\n### Sample input file\n```text\n5\n4 9 2 7 8\n```\n### Sample output\n```text\n30 2 9\n```',
    referenceCode:
      '#include <stdio.h>\nint main(void){FILE *f=fopen("testdata.in","r");if(!f)return 1;int n,x,min=0,max=0;long long sum=0;if(fscanf(f,"%d",&n)!=1)return 1;for(int i=0;i<n;i++){fscanf(f,"%d",&x);sum+=x;if(i==0||x<min)min=x;if(i==0||x>max)max=x;}fclose(f);printf("%lld %d %d\\n",sum,min,max);return 0;}',
    tests: [
      ['Sample 1', '5\n4 9 2 7 8\n', '30 2 9\n'],
      ['Single weight', '1\n0\n', '0 0 0\n'],
      ['Equal weights', '4\n17 17 17 17\n', '68 17 17\n'],
      ['Large weights', '4\n1000000 0 999999 1000000\n', '2999999 0 1000000\n'],
    ],
  },
];
