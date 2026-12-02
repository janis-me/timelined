import { useStaticSearch } from 'fumadocs-core/search/client';
import {
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
  SearchDialog as Shell,
} from 'fumadocs-ui/components/dialog/search';
import type { SharedProps } from 'fumadocs-ui/contexts/search';

/** Search in the browser, in the index that the build writes to `/search.json` (`routes/search[.]json.ts`). */
export function SearchDialog(props: SharedProps) {
  const search = useStaticSearch({ from: '/search.json' });
  return (
    <Shell {...search} {...props}>
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList />
      </SearchDialogContent>
    </Shell>
  );
}
