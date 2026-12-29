import { render, screen } from '@testing-library/react-native';

import { Picture } from '../Picture';

describe('사진', () => {
  it('천천히 나타나지 않고 바로 보인다. 받은 모양은 그대로 넘긴다', async () => {
    await render(<Picture source={{ uri: 'data:image/jpeg;base64,AA' }} style={{ width: 40 }} resizeMode="contain" testID="picture" />);
    expect(screen.getByTestId('picture').props).toMatchObject({ fadeDuration: 0, style: { width: 40 }, resizeMode: 'contain' });
  });
});
