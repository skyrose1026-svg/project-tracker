# Project Tracker

Treat the existing Project Tracker as a working application.

Before implementing any feature, review the relevant code, data structures, storage behavior, tests, and existing user interactions.

Make the smallest coherent set of changes that fully implements the request.

Preserve all unrelated functionality, user data, design patterns, and existing working behavior.

If a requested feature requires changing shared infrastructure, identify and update all affected consumers and add regression tests.

Do not silently change application behavior outside the requested scope.

Before finishing, review the diff, run available tests and builds, and report any remaining issues honestly.

## 1. Protect Existing Code

1. Preserve all existing functionality unless I explicitly request its removal.
2. Inspect relevant files before making changes.
3. Modify only files necessary for the requested feature.
4. Avoid unrelated refactoring, formatting, or renaming.
5. Reuse existing components, utilities, styles, and patterns.
6. Preserve existing public interfaces and function signatures where possible.
7. Do not overwrite unrelated uncommitted changes.
8. Avoid introducing new dependencies unless genuinely necessary.
9. Never replace working features with simplified placeholders.
10. Check for existing implementations before adding similar functionality.

## 2. Prevent Data Loss

11. Preserve existing user data across updates.
12. Version data migrations and test older saved formats.
13. Never clear browser storage automatically to resolve errors.
14. Validate imported data before saving it.
15. Preserve unsaved edits when a save fails.
16. Prevent duplicate IDs and invalid relationships.
17. Handle simultaneous browser tabs without silently overwriting changes.
18. Confirm permanent deletions and provide Undo where practical.
19. Preserve backup, export, and restore compatibility.
20. Never report a successful save before persistence succeeds.

## 3. Maintain User Experience

21. Keep common actions simple and recognizable.
22. Use consistent labels, icons, colors, and interaction patterns.
23. Keep important actions visible.
24. Provide immediate feedback for user actions.
25. Show clear loading, success, empty, and error states.
26. Preserve filters, drafts, and navigation context where appropriate.
27. Avoid unnecessary confirmation dialogs.
28. Make mobile controls comfortable to use.
29. Support keyboard navigation and visible focus.
30. Keep text concise and make interfaces understandable at a glance.

## 4. Prevent Technical Bugs

31. Check every affected feature for dependency changes.
32. Update imports and exports when modifying modules.
33. Avoid duplicate event listeners and repeated initialization.
34. Handle missing, empty, and unexpected values.
35. Handle asynchronous failures and release loading states reliably.
36. Avoid stale state and outdated UI after updates.
37. Keep business logic centralized.
38. Use stable IDs when tracking items.
39. Avoid unsafe HTML rendering of user-provided text.
40. Preserve existing deployment paths and offline behavior.
41. Avoid unnecessary full-page or full-dashboard rendering.
42. Clean up timers, listeners, and temporary resources when appropriate.

## 5. Testing Requirements

43. Run existing tests before changes when possible to establish a baseline.
44. Add regression tests for new functionality and fixed bugs.
45. Test successful and failed operations.
46. Test empty collections and unusual inputs.
47. Test existing data after migrations.
48. Test interactions between affected features.
49. Run the production build when available.
50. Check desktop, mobile, and keyboard interactions where possible.
51. Never delete or weaken tests merely to make them pass.
52. Report tests that could not be run.

## 6. Feature Compatibility

53. Check Dashboard, Projects, Tasks, Calendar, Goals, and AI features when shared data changes.
54. Keep progress calculations consistent across views.
55. Preserve recurrence and deadline behavior.
56. Ensure search and filters return accurate results.
57. Update all affected views after data changes.
58. Avoid duplicate records when connecting existing features.
59. Keep existing design and terminology consistent.
60. Review import/export compatibility whenever the data model changes.

## 7. Development Workflow

61. Inspect the existing implementation before planning changes.
62. Identify affected files and dependencies.
63. Implement changes in small, coherent steps.
64. Verify each meaningful step.
65. Fix underlying causes of bugs.
66. Review the final diff for unrelated changes.
67. Update documentation when behavior changes.
68. Avoid speculative features outside the requested scope.
69. Preserve backward compatibility wherever practical.
70. Finish with a summary of changes, tests, and remaining limitations.
